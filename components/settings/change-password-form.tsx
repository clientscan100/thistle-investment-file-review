'use client'

import { useId, useState, useTransition } from 'react'
import { KeyRound } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { SettingsCard } from '@/components/settings/settings-card'
import { changePassword } from '@/app/actions/firm'

export function ChangePasswordForm({ hasPassword }: { hasPassword: boolean }) {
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
        if (password.length < 8) return setError('Use at least 8 characters.')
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
            ? 'Pick a strong password with at least 8 characters. Changing it signs out your other devices; you stay signed in here.'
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
          <Input id={newId} type="password" value={password} minLength={8} maxLength={72} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={confirmId}>Confirm new password</Label>
          <Input id={confirmId} type="password" value={confirm} minLength={8} maxLength={72} autoComplete="new-password" onChange={(e) => setConfirm(e.target.value)} />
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
