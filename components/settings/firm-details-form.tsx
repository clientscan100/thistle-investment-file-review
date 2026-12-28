'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { Textarea } from '@/components/ui/textarea'
import { SettingsCard } from '@/components/settings/settings-card'
import { updateCompanyDetails } from '@/app/actions/firm'

export type CompanyDetails = {
  name: string
  frn: string
  address: string
  phone: string
  website: string
}

export function FirmDetailsForm({ initial, canEdit }: { initial: CompanyDetails; canEdit: boolean }) {
  const router = useRouter()
  const [saved, setSaved] = useState(initial)
  const [values, setValues] = useState(initial)
  const [pending, startTransition] = useTransition()

  const changed = (Object.keys(values) as (keyof CompanyDetails)[]).some((key) => values[key].trim() !== saved[key].trim())
  const set = (key: keyof CompanyDetails) => (value: string) => setValues((current) => ({ ...current, [key]: value }))

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        startTransition(async () => {
          const result = await updateCompanyDetails(values)
          if (!result.ok) return void toast.error(result.error)
          toast.success('Company details saved')
          setSaved(values)
          router.refresh()
        })
      }}
    >
      <SettingsCard
        title="Company details"
        description={canEdit ? 'Only the company name is required.' : 'Only owners and admins can change company details.'}
        footer={
          canEdit ? (
            <Button type="submit" disabled={pending || !values.name.trim() || !changed}>
              {pending ? <Spinner /> : null}
              Save
            </Button>
          ) : undefined
        }
      >
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Label htmlFor="company-name">Company name</Label>
            <Input id="company-name" value={values.name} maxLength={200} disabled={!canEdit} onChange={(e) => set('name')(e.target.value)} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="company-frn">FCA firm reference number (FRN)</Label>
            <Input
              id="company-frn"
              inputMode="numeric"
              value={values.frn}
              maxLength={7}
              placeholder="For example 123456"
              disabled={!canEdit}
              onChange={(e) => set('frn')(e.target.value.replace(/\D/g, ''))}
            />
            <p className="text-sm text-muted-foreground">6 or 7 digits. You can find it on the FCA Register.</p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="company-address">Registered address</Label>
            <Textarea
              id="company-address"
              rows={3}
              value={values.address}
              maxLength={500}
              disabled={!canEdit}
              onChange={(e) => set('address')(e.target.value)}
            />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="company-phone">Phone</Label>
              <Input
                id="company-phone"
                type="tel"
                value={values.phone}
                maxLength={40}
                placeholder="+44 20 7946 0000"
                disabled={!canEdit}
                onChange={(e) => set('phone')(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="company-website">Website</Label>
              <Input
                id="company-website"
                inputMode="url"
                value={values.website}
                maxLength={200}
                placeholder="www.example.co.uk"
                disabled={!canEdit}
                onChange={(e) => set('website')(e.target.value)}
              />
            </div>
          </div>
        </div>
      </SettingsCard>
    </form>
  )
}
