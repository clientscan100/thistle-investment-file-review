'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { SettingsCard } from '@/components/settings/settings-card'
import { updateFirmName } from '@/app/actions/firm'

export function FirmDetailsForm({ initialName, canEdit }: { initialName: string; canEdit: boolean }) {
  const router = useRouter()
  const [name, setName] = useState(initialName)
  const [pending, startTransition] = useTransition()

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        startTransition(async () => {
          const result = await updateFirmName({ name })
          if (!result.ok) return void toast.error(result.error)
          toast.success('Firm details saved')
          router.refresh()
        })
      }}
    >
      <SettingsCard
        title="Firm"
        description={canEdit ? undefined : 'Only owners and admins can change firm details.'}
        footer={
          canEdit ? (
            <Button type="submit" disabled={pending || !name.trim() || name.trim() === initialName}>
              {pending ? <Spinner /> : null}
              Save
            </Button>
          ) : undefined
        }
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="firm-name">Firm name</Label>
          <Input id="firm-name" value={name} maxLength={200} disabled={!canEdit} onChange={(e) => setName(e.target.value)} />
        </div>
      </SettingsCard>
    </form>
  )
}
