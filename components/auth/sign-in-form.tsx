'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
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

export function SignInForm({ next, initialError }: { next: string; initialError: string | null }) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(initialError)
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setLoading(true)
    setError(null)
    const supabase = createClient()
    const { error } = await supabase.auth.signInWithPassword({
      email: String(form.get('email') ?? '').trim(),
      password: String(form.get('password') ?? ''),
    })
    if (error) {
      setLoading(false)
      setError(friendlyError(error.code, error.status))
      return
    }
    router.replace(next)
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-5">
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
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
