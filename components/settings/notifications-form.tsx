'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { SettingsCard } from '@/components/settings/settings-card'
import { updateNotificationPreferences } from '@/app/actions/firm'

type Values = { readFinished: boolean; readFailed: boolean }

export function NotificationsForm({ initial }: { initial: Values }) {
  const router = useRouter()
  const [values, setValues] = useState(initial)
  const [pending, startTransition] = useTransition()
  const unchanged = values.readFinished === initial.readFinished && values.readFailed === initial.readFailed

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        startTransition(async () => {
          const result = await updateNotificationPreferences(values)
          if (!result.ok) return void toast.error(result.error)
          toast.success('Email preferences saved')
          router.refresh()
        })
      }}
    >
      <SettingsCard
        title="Email"
        footer={
          <Button type="submit" disabled={pending || unchanged}>
            {pending ? <Spinner /> : null}
            Save
          </Button>
        }
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <Label htmlFor="notify-finished">When a document has been read</Label>
            <p className="text-sm text-muted-foreground">Useful after a large upload, so you do not have to wait on the page.</p>
          </div>
          <Switch id="notify-finished" checked={values.readFinished} onCheckedChange={(readFinished) => setValues((v) => ({ ...v, readFinished }))} />
        </div>
        <div className="flex items-start justify-between gap-4 border-t border-border pt-4">
          <div className="flex flex-col gap-1">
            <Label htmlFor="notify-failed">When a document could not be read</Label>
            <p className="text-sm text-muted-foreground">So a stuck file does not go unnoticed.</p>
          </div>
          <Switch id="notify-failed" checked={values.readFailed} onCheckedChange={(readFailed) => setValues((v) => ({ ...v, readFailed }))} />
        </div>
        <p className="text-sm text-muted-foreground">
          Your choices are saved, but FileTrace does not send these emails yet. They will start once email sending is switched on.
        </p>
      </SettingsCard>
    </form>
  )
}
