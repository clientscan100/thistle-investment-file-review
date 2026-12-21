'use client'

import { useState } from 'react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { createClient } from '@/lib/supabase/client'

function friendlyError(code: string | undefined, status: number | undefined) {
  if (code === 'weak_password') return 'That password is too weak. Use at least 8 characters with a mix of letters and numbers.'
  if (status === 429 || code === 'over_email_send_rate_limit') return 'Too many attempts. Please wait a few minutes and try again.'
  if (code === 'email_address_invalid') return 'Please use a valid email address.'
  return "We couldn't create your account. Please try again."
}

export function SignUpForm({ next }: { next: string }) {
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const email = String(form.get('email') ?? '').trim()
    const password = String(form.get('password') ?? '')
    if (password.length < 8) {
      setError('Use at least 8 characters for your password.')
      return
    }
    setLoading(true)
    setError(null)
    const supabase = createClient()
    const base = process.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL ?? `${window.location.origin}/auth/callback`
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${base}${base.includes('?') ? '&' : '?'}next=${encodeURIComponent(next)}`,
        data: { full_name: String(form.get('full_name') ?? '').trim() },
      },
    })
    setLoading(false)
    if (error) {
      setError(friendlyError(error.code, error.status))
      return
    }
    setSentTo(email)
  }

  if (sentTo) {
    return (
      <Alert role="status">
        <AlertDescription>
          Check your inbox. If {sentTo} can be registered, we&apos;ve sent a link to confirm it.
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor="full_name">Full name</Label>
        <Input id="full_name" name="full_name" autoComplete="name" required maxLength={200} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">Work email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Password</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
      </div>
      <Button type="submit" disabled={loading} className="w-full">
        {loading ? <Spinner /> : null}
        Create account
      </Button>
    </form>
  )
}
