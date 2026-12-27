'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Hint } from '@/components/iaat/hint'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import type { CaseStatus } from '@/lib/cases/status'
import { DOCUMENT_TYPE_LABEL, DOCUMENT_TYPES, type DocumentType } from '@/lib/iaat/document-types'

export type SetupDocument = { id: string; name: string; type: DocumentType; included: boolean; ready: boolean }

const REFRESH_MS = 1500

export function DocumentSetup({
  caseId,
  documents,
  submitLabel,
  onStarted,
}: {
  caseId: string
  documents: SetupDocument[]
  submitLabel: string
  onStarted?: () => void
}) {
  const router = useRouter()
  const [choices, setChoices] = useState(() => documents.map((d) => ({ ...d, included: d.included && d.ready })))
  const [starting, setStarting] = useState(false)

  const used = choices.filter((c) => c.included)
  const has = (type: DocumentType) => used.some((c) => c.type === type)
  const missing = [
    has('suitability_report') ? null : 'Suitability Report',
    has('fact_find') ? null : 'Fact Find',
  ].filter(Boolean)

  function change(id: string, patch: Partial<SetupDocument>) {
    setChoices((current) => current.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  }

  async function start() {
    setStarting(true)
    // The request stays open until the sheet is filled in, so the page follows progress from the saved record instead.
    const request = fetch(`/api/cases/${caseId}/iaat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ documents: choices.map(({ id, type, included }) => ({ id, type, included })) }),
    })
    // Re-render once the run is recorded, so the page swaps to its progress view, which polls from then on.
    const watching = setInterval(async () => {
      const res = await fetch(`/api/cases/${caseId}/status`, { cache: 'no-store' }).catch(() => null)
      const status = res?.ok ? ((await res.json()) as CaseStatus) : null
      if (!status?.sheet?.running) return
      clearInterval(watching)
      onStarted?.()
      router.refresh()
    }, REFRESH_MS)
    try {
      const res = await request
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null
        toast.error(body?.error ?? 'Could not fill in the sheet. Please try again.')
      }
    } catch {
      toast.error('The connection was lost. The sheet may still be filling in.')
    } finally {
      clearInterval(watching)
      onStarted?.()
      setStarting(false)
      router.refresh()
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
        {choices.map((d) => (
          <li key={d.id} className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium" title={d.name}>
                {d.name}
              </span>
              {d.ready ? null : <span className="text-xs text-warning-foreground">Not read yet, so it cannot be used</span>}
            </div>
            <div className="flex items-center gap-4">
              <Select value={d.type} onValueChange={(type) => change(d.id, { type: type as DocumentType })} disabled={!d.included}>
                <SelectTrigger className="w-56" aria-label={`Type of ${d.name}`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DOCUMENT_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {DOCUMENT_TYPE_LABEL[t]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex items-center gap-2">
                <Switch id={`use-${d.id}`} checked={d.included} disabled={!d.ready} onCheckedChange={(included) => change(d.id, { included })} />
                <Label htmlFor={`use-${d.id}`} className="text-sm">
                  Use<span className="sr-only"> {d.name}</span>
                </Label>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {used.length && missing.length ? (
        <p role="status" className="rounded-md border border-warning/40 bg-warning-muted px-4 py-3 text-sm text-warning-foreground">
          No document is marked as the {missing.join(' or the ')}. Many answers will be missing without it.
        </p>
      ) : null}
      <div>
        <Hint label="Read the ticked documents and fill in the sheet. This takes a few minutes.">
          <Button onClick={start} disabled={starting || !used.length}>
            {starting ? <Spinner /> : null}
            {submitLabel}
          </Button>
        </Hint>
      </div>
    </div>
  )
}
