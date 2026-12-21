'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { SettingsCard } from '@/components/settings/settings-card'
import { updateProfileName } from '@/app/actions/firm'

export function ProfileForm({ initialName, email }: { initialName: string; email: string }) {
  const router = useRouter()
  const [name, setName] = useState(initialName)
  const [pending, startTransition] = useTransition()

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        startTransition(async () => {
          const result = await updateProfileName({ fullName: name })
          if (!result.ok) return void toast.error(result.error)
          toast.success('Profile saved')
          router.refresh()
        })
      }}
    >
      <SettingsCard
        title="Your profile"
        footer={
          <Button type="submit" disabled={pending || name.trim() === initialName}>
            {pending ? <Spinner /> : null}
            Save
          </Button>
        }
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="profile-name">Full name</Label>
          <Input id="profile-name" value={name} maxLength={200} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="profile-email">Email</Label>
          <Input id="profile-email" value={email} readOnly disabled />
        </div>
      </SettingsCard>
    </form>
  )
}
