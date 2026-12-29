'use client'

import { useId, useState, useTransition } from 'react'
import { KeyRound } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { SettingsCard } from '@/components/settings/settings-card'
import { PasswordInput } from '@/components/auth/password-input'
import { PasswordRules } from '@/components/auth/password-rules'
import { changePassword } from '@/app/actions/firm'
import { PASSWORD_MAX_BYTES, passwordProblem } from '@/lib/auth/password-policy'

export function ChangePasswordForm({ hasPassword, email, name }: { hasPassword: boolean; email?: string | null; name?: string | null }) {
  const newId = useId()
  const confirmId = useId()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        setError(null)
        const problem = passwordProblem(password, { email, name })
        if (problem) return setError(problem)
        if (password !== confirm) return setError('The two passwords do not match.')
        startTransition(async () => {
          const result = await changePassword({ password })
          if (!result.ok) return setError(result.error)
          setPassword('')
          setConfirm('')
          toast.success('Password changed. Your other devices have been signed out.')
        })
      }}
    >
      <SettingsCard
        title={hasPassword ? 'Change password' : 'Set a password'}
        description={
          hasPassword
            ? 'Pick a strong password that meets the requirements below. Changing it signs out your other devices; you stay signed in here.'
            : 'You currently sign in with Microsoft. You can also set a password to sign in with your email.'
        }
        footer={
          <Button type="submit" disabled={pending || !password || !confirm}>
            {pending ? <Spinner /> : <KeyRound aria-hidden="true" />}
            {hasPassword ? 'Change password' : 'Set password'}
          </Button>
        }
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor={newId}>New password</Label>
          <PasswordInput id={newId} value={password} maxLength={PASSWORD_MAX_BYTES} autoComplete="new-password" aria-describedby={`${newId}-rules`} onChange={(e) => setPassword(e.target.value)} />
          <div id={`${newId}-rules`}>
            <PasswordRules password={password} context={{ email, name }} />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={confirmId}>Confirm new password</Label>
          <PasswordInput id={confirmId} value={confirm} maxLength={PASSWORD_MAX_BYTES} autoComplete="new-password" onChange={(e) => setConfirm(e.target.value)} />
        </div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </SettingsCard>
    </form>
  )
}
