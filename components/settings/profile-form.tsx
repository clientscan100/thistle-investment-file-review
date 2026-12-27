'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { SettingsCard } from '@/components/settings/settings-card'
import { updateProfile } from '@/app/actions/firm'

type Values = { fullName: string; jobTitle: string; phone: string; professionalRegistration: string }

export function ProfileForm({ initial, email }: { initial: Values; email: string }) {
  const router = useRouter()
  const [values, setValues] = useState(initial)
  const [pending, startTransition] = useTransition()

  const set = (key: keyof Values) => (e: React.ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, [key]: e.target.value }))
  const unchanged = (Object.keys(initial) as (keyof Values)[]).every((key) => values[key].trim() === initial[key])

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        startTransition(async () => {
          const result = await updateProfile(values)
          if (!result.ok) return void toast.error(result.error)
          toast.success('Profile saved')
          router.refresh()
        })
      }}
    >
      <SettingsCard
        title="Your profile"
        footer={
          <Button type="submit" disabled={pending || unchanged}>
            {pending ? <Spinner /> : null}
            Save
          </Button>
        }
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="profile-name">Full name</Label>
          <Input id="profile-name" value={values.fullName} maxLength={200} onChange={set('fullName')} autoComplete="name" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="profile-email">Email</Label>
          <Input id="profile-email" value={email} readOnly disabled />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="profile-job-title">Job title</Label>
          <Input
            id="profile-job-title"
            value={values.jobTitle}
            maxLength={100}
            onChange={set('jobTitle')}
            autoComplete="organization-title"
            aria-describedby="profile-job-title-hint"
          />
          <p id="profile-job-title-hint" className="text-xs text-muted-foreground">
            Shown to your colleagues on the Team page. It does not change what you can do in FileTrace.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="profile-phone">Phone number (optional)</Label>
          <Input
            id="profile-phone"
            type="tel"
            value={values.phone}
            maxLength={40}
            onChange={set('phone')}
            autoComplete="tel"
            aria-describedby="profile-phone-hint"
          />
          <p id="profile-phone-hint" className="text-xs text-muted-foreground">
            Colleagues in your company can see this, so they can reach you about a case.
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="profile-registration">Professional registration (optional)</Label>
          <Input
            id="profile-registration"
            value={values.professionalRegistration}
            maxLength={60}
            onChange={set('professionalRegistration')}
            aria-describedby="profile-registration-hint"
          />
          <p id="profile-registration-hint" className="text-xs text-muted-foreground">
            For example, your FCA individual reference number. Colleagues in your company can see this.
          </p>
        </div>
      </SettingsCard>
    </form>
  )
}
