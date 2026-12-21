import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'
import type { EmailOtpType } from '@supabase/supabase-js'
import { completeMicrosoftSignIn } from '@/lib/auth/sso'
import { safeNextPath } from '@/lib/auth/safe-next'

/**
 * Runs the tenant/domain gate for Microsoft sign-ins. Returns a redirect to
 * /signin (after ending the session) when the sign-in is not allowed, or
 * null to continue. Non-Microsoft sessions pass straight through.
 */
async function checkMicrosoftSignIn(
  supabase: Awaited<ReturnType<typeof createClient>>,
  origin: string,
): Promise<NextResponse | null> {
  const { data: { user } } = await supabase.auth.getUser()
  if (user?.app_metadata?.provider !== 'azure') return null

  const result = await completeMicrosoftSignIn(user)
  if (result.ok) return null

  await supabase.auth.signOut()
  const url = new URL(`${origin}/signin`)
  url.searchParams.set('sso_error', result.reason)
  return NextResponse.redirect(url)
}

/**
 * Magic-link / OAuth callback handler.
 *
 * Supabase email links can arrive in two flavours:
 *
 * 1. **PKCE flow** (`?code=xxx`)
 *    The browser that initiated sign-up stores a `code_verifier` cookie.
 *    We call `exchangeCodeForSession(code)` which verifies the challenge.
 *    This fails if the user opens the link in a different browser/app
 *    (e.g. Outlook's in-app browser) because the cookie isn't there.
 *
 * 2. **Token-hash flow** (`?token_hash=xxx&type=signup|magiclink|recovery|...`)
 *    Supabase includes these params in confirmation emails. We call
 *    `verifyOtp({ token_hash, type })` which does NOT require the original
 *    browser's cookies — it works from any app. This is the recommended
 *    path for cross-app compatibility.
 *
 * We try token-hash first (if present), then fall back to PKCE code.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl

  const tokenHash = searchParams.get('token_hash')
  const type = searchParams.get('type') as EmailOtpType | null
  const code = searchParams.get('code')

  // After confirming an email link, users expect to land in the app rather
  // than the marketing home page. Default to /dashboard if the caller did
  // not specify an explicit next URL.
  const next = safeNextPath(searchParams.get('next'), '/dashboard', origin)

  const supabase = await createClient()

  // Idempotency guard: if the user is already authenticated (e.g. an
  // email link prefetcher already consumed the token but established
  // the session, or a previous tab verified successfully), skip the
  // verification call entirely. Without this, the second click on a
  // single-use link returns "expired" even though the user is already
  // signed in. See /auth/confirm for the same pattern.
  const { data: { user: existingUser } } = await supabase.auth.getUser()
  if (existingUser) {
    console.log('[auth/callback] User already authenticated, skipping verify')
    return NextResponse.redirect(`${origin}${next}`)
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Path 1: Token-hash flow (works from any browser/app)
  // ─────────────────────────────────────────────────────────────────────────
  if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type })

    if (error) {
      // Race-condition recovery: a parallel request may have just
      // established the session between our getUser() check above and
      // this verifyOtp call. Re-check before showing the error page.
      const { data: { user: userAfter } } = await supabase.auth.getUser()
      if (userAfter) {
        console.log('[auth/callback] Session established by parallel request, redirecting')
        return NextResponse.redirect(`${origin}${next}`)
      }

      console.error('[auth/callback] verifyOtp failed:', {
        code: error.code,
        name: error.name,
        message: error.message,
        status: error.status,
      })
      const errorUrl = new URL(`${origin}/auth/error`)
      errorUrl.searchParams.set('error', error.code ?? 'unknown')
      errorUrl.searchParams.set('message', error.message)
      return NextResponse.redirect(errorUrl)
    }

    const rejected = await checkMicrosoftSignIn(supabase, origin)
    if (rejected) return rejected

    return NextResponse.redirect(`${origin}${next}`)
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Path 2: PKCE code flow (requires same browser that initiated sign-up)
  // ─────────────────────────────────────────────────────────────────────────
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)

    if (error) {
      // Same race-condition recovery as above.
      const { data: { user: userAfter } } = await supabase.auth.getUser()
      if (userAfter) {
        console.log('[auth/callback] Session established by parallel request, redirecting')
        return NextResponse.redirect(`${origin}${next}`)
      }

      console.error('[auth/callback] exchangeCodeForSession failed:', {
        code: error.code,
        name: error.name,
        message: error.message,
        status: error.status,
      })
      const errorUrl = new URL(`${origin}/auth/error`)
      errorUrl.searchParams.set('error', error.code ?? 'unknown')
      errorUrl.searchParams.set('message', error.message)
      return NextResponse.redirect(errorUrl)
    }

    const rejected = await checkMicrosoftSignIn(supabase, origin)
    if (rejected) return rejected

    return NextResponse.redirect(`${origin}${next}`)
  }

  // No token_hash or code — malformed URL or stale bookmark.
  console.warn('[auth/callback] No token_hash or code param in request URL')
  return NextResponse.redirect(`${origin}/auth/error?error=missing_code`)
}
