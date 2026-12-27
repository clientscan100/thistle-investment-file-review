'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { SettingsCard } from '@/components/settings/settings-card'
import { updateDisplayPreferences } from '@/app/actions/firm'
import { DATE_FORMATS, TIME_ZONES, type DateFormat, type DisplayPrefs } from '@/lib/display-prefs'
import { formatDateTime } from '@/lib/format'

const EXAMPLE_MOMENT = '2026-12-23T14:05:00Z'

export function DisplayForm({ initial }: { initial: DisplayPrefs }) {
  const router = useRouter()
  const [prefs, setPrefs] = useState(initial)
  const [pending, startTransition] = useTransition()
  const unchanged = prefs.dateFormat === initial.dateFormat && prefs.timeZone === initial.timeZone

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        startTransition(async () => {
          const result = await updateDisplayPreferences(prefs)
          if (!result.ok) return void toast.error(result.error)
          toast.success('Display settings saved')
          router.refresh()
        })
      }}
    >
      <SettingsCard
        title="Dates and times"
        footer={
          <Button type="submit" disabled={pending || unchanged}>
            {pending ? <Spinner /> : null}
            Save
          </Button>
        }
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="pref-date-format">Date format</Label>
          <Select value={prefs.dateFormat} onValueChange={(dateFormat) => setPrefs((p) => ({ ...p, dateFormat: dateFormat as DateFormat }))}>
            <SelectTrigger id="pref-date-format" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DATE_FORMATS.map((f) => (
                <SelectItem key={f.value} value={f.value}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="pref-time-zone">Time zone</Label>
          <Select value={prefs.timeZone} onValueChange={(timeZone) => setPrefs((p) => ({ ...p, timeZone }))}>
            <SelectTrigger id="pref-time-zone" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TIME_ZONES.map((z) => (
                <SelectItem key={z.value} value={z.value}>
                  {z.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          Example: {formatDateTime(EXAMPLE_MOMENT, prefs)}
        </p>
      </SettingsCard>
    </form>
  )
}
