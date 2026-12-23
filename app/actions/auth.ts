'use server'

import { headers } from 'next/headers'
import { z } from 'zod'
import { passwordProblem } from '@/lib/auth/password-policy'
import { safeNextPath } from '@/lib/auth/safe-next'
import { createClient } from '@/lib/supabase/server'
import type { ActionResult } from '@/app/actions/firm'

const input = z.object({
  fullName: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(254),
  password: z.string().max(1000),
  next: z.string().max(2000),
})

/** Checks the password policy on the server, then creates the account. Sign-up never calls Supabase from the browser. */
export async function signUpWithPassword(raw: z.input<typeof input>): Promise<ActionResult> {
  const parsed = input.safeParse(raw)
  if (!parsed.success) return { ok: false, error: 'Please enter your name and a valid email address.' }
  const { fullName, email, password } = parsed.data

  const problem = passwordProblem(password, { email, name: fullName })
  if (problem) return { ok: false, error: problem }

  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host')
  const proto = h.get('x-forwarded-proto') ?? 'https'
  const base = process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ?? `${proto}://${host}/auth/callback`
  const next = safeNextPath(parsed.data.next, '/onboarding')

  const supabase = await createClient()
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${base}${base.includes('?') ? '&' : '?'}next=${encodeURIComponent(next)}`,
      data: { full_name: fullName },
    },
  })
  if (error) {
    if (error.code === 'weak_password') return { ok: false, error: 'That password is too weak. Choose a longer or less common one.' }
    if (error.status === 429 || error.code === 'over_email_send_rate_limit') return { ok: false, error: 'Too many attempts. Please wait a few minutes and try again.' }
    if (error.code === 'email_address_invalid') return { ok: false, error: 'Please use a valid email address.' }
    return { ok: false, error: "We couldn't create your account. Please try again." }
  }
  return { ok: true }
}
