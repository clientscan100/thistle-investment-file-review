'use client'

import { useState } from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { MicrosoftButton } from '@/components/auth/microsoft-button'
import { PasswordInput } from '@/components/auth/password-input'
import { createClient } from '@/lib/supabase/client'

function friendlyError(code: string | undefined, status: number | undefined) {
  if (code === 'email_not_confirmed') return 'Please confirm your email address first. Check your inbox for the link.'
  if (status === 429 || code === 'over_request_rate_limit') return 'Too many attempts. Please wait a minute and try again.'
  if (code === 'invalid_credentials') {
    return "That email and password don't match. Use the eye icon to check what you typed, or choose Continue with Microsoft if your company uses it."
  }
  return 'Something went wrong signing you in. Please try again.'
}

const SIGN_IN_TIMEOUT_MS = 20_000
const SLOW_REDIRECT_MS = 8_000

function reportTiming(phase: string, timings: { signInMs?: number; sinceSubmitMs?: number }) {
  const body = JSON.stringify({ phase, ...timings })
  try {
    if (navigator.sendBeacon?.('/api/auth/sign-in-timing', new Blob([body], { type: 'application/json' }))) return
    void fetch('/api/auth/sign-in-timing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {})
  } catch {}
}

export function SignInForm({ next, initialError }: { next: string; initialError: string | null }) {
  const [error, setError] = useState<string | null>(initialError)
  const [loading, setLoading] = useState(false)
  const [redirectSlow, setRedirectSlow] = useState(false)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setLoading(true)
    setError(null)
    setRedirectSlow(false)
    const startedAt = performance.now()
    const supabase = createClient()

    let timeoutId: ReturnType<typeof setTimeout> | undefined
    const timedOut = new Promise<'timeout'>((resolve) => {
      timeoutId = setTimeout(() => resolve('timeout'), SIGN_IN_TIMEOUT_MS)
    })
    const result = await Promise.race([
      supabase.auth.signInWithPassword({
        email: String(form.get('email') ?? '').trim(),
        password: String(form.get('password') ?? ''),
      }),
      timedOut,
    ])
    clearTimeout(timeoutId)
    const signInMs = performance.now() - startedAt

    if (result === 'timeout') {
      reportTiming('sign_in_slow', { signInMs })
      setLoading(false)
      setError('Signing in is taking much longer than usual. Close any other FileTrace tabs, then try again.')
      return
    }
    if (result.error) {
      reportTiming('failed', { signInMs })
      setLoading(false)
      setError(friendlyError(result.error.code, result.error.status))
      return
    }

    reportTiming('signed_in', { signInMs })
    setTimeout(() => {
      reportTiming('redirect_slow', { signInMs, sinceSubmitMs: performance.now() - startedAt })
      setRedirectSlow(true)
    }, SLOW_REDIRECT_MS)
    // A full page load picks up the new session cookies directly, rather than relying on a client-side refresh.
    window.location.assign(next)
  }

  return (
    <div className="flex flex-col gap-5">
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {redirectSlow ? (
        <Alert role="status">
          <AlertDescription>
            <span>
              {"You're signed in, but opening FileTrace is taking longer than usual. "}
              <a href={next} className="font-medium text-primary underline underline-offset-4">
                Continue to FileTrace
              </a>
            </span>
          </AlertDescription>
        </Alert>
      ) : null}
      <MicrosoftButton next={next} onError={setError} />
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        or
        <span className="h-px flex-1 bg-border" />
      </div>
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="password">Password</Label>
          <PasswordInput id="password" name="password" autoComplete="current-password" required />
        </div>
        <Button type="submit" disabled={loading} className="w-full">
          {loading ? <Spinner /> : null}
          Sign in
        </Button>
      </form>
    </div>
  )
}
