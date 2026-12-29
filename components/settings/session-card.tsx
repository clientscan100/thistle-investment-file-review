'use client'

import { useTransition } from 'react'
import { LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { SettingsCard } from '@/components/settings/settings-card'
import { signOut, signOutEverywhere } from '@/app/actions/firm'

export function SessionCard({ email }: { email: string }) {
  const [pending, startTransition] = useTransition()

  function run(action: () => Promise<void>) {
    startTransition(async () => {
      await action()
      // Full page load so no cached signed-in pages or in-memory auth state survive into the next sign-in.
      window.location.assign('/signin')
    })
  }

  return (
    <SettingsCard title="Session">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-medium text-foreground">{email}</span>
          <span className="text-sm text-muted-foreground">Signed in to FileTrace</span>
        </div>
        <Button type="button" variant="outline" disabled={pending} onClick={() => run(signOut)}>
          {pending ? <Spinner /> : <LogOut aria-hidden="true" />}
          Sign out
        </Button>
      </div>
      <div className="flex flex-col items-start gap-1 border-t border-border pt-4">
        <h3 className="text-sm font-medium text-foreground">Sign out of all devices</h3>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Revokes every active session for {email}. Use this if you have lost a device or shared a session you did not mean to.
        </p>
        <Button type="button" variant="link" disabled={pending} onClick={() => run(signOutEverywhere)} className="h-auto px-0 pt-2 text-destructive">
          Sign out everywhere
        </Button>
      </div>
    </SettingsCard>
  )
}
