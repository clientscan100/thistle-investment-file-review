'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState, useTransition } from 'react'
import { Check, Pencil, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { updateDataPoint } from '@/app/actions/documents'
import type { DataPointDefinition, StoredDataPoint, StoredDataPoints } from '@/lib/documents/extract'
import type { ExtractionStatus } from '@/components/documents/extraction-status-badge'
import { cn } from '@/lib/utils'

export function DataPointReview({
  documentId,
  status,
  definitions,
  points,
}: {
  documentId: string
  status: ExtractionStatus
  definitions: DataPointDefinition[]
  points: StoredDataPoints
}) {
  const router = useRouter()
  const [foundOnly, setFoundOnly] = useState(true)
  const busy = status === 'pending' || status === 'running'

  useEffect(() => {
    if (!busy) return
    const t = setInterval(() => router.refresh(), 4000)
    return () => clearInterval(t)
  }, [busy, router])

  const groups = useMemo(() => {
    const map = new Map<string, DataPointDefinition[]>()
    for (const d of definitions) {
      if (foundOnly && !points[d.key]?.value) continue
      map.set(d.category, [...(map.get(d.category) ?? []), d])
    }
    return Array.from(map.entries())
  }, [definitions, points, foundOnly])

  const found = definitions.filter((d) => points[d.key]?.value).length

  if (busy) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-border bg-card px-5 py-8 text-sm text-muted-foreground" aria-live="polite">
        <Spinner />
        Claude is reading this document. This usually takes under a minute.
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{found}</span> of {definitions.length} data points found. Check each value against the
          document before relying on it.
        </p>
        <div className="flex items-center gap-2">
          <Switch id="found-only" checked={foundOnly} onCheckedChange={setFoundOnly} />
          <Label htmlFor="found-only" className="text-sm font-normal">
            Found only
          </Label>
        </div>
      </div>

      {groups.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border bg-card px-5 py-8 text-center text-sm text-muted-foreground">
          No data points were found in this document.
        </p>
      ) : (
        groups.map(([category, defs]) => (
          <section key={category} aria-labelledby={`cat-${category}`} className="overflow-hidden rounded-lg border border-border bg-card">
            <h2 id={`cat-${category}`} className="border-b border-border bg-brand-muted px-4 py-2.5 font-serif text-base font-semibold text-brand">
              {category}
            </h2>
            <ul className="divide-y divide-border">
              {defs.map((d) => (
                <DataPointRow key={d.key} documentId={documentId} definition={d} point={points[d.key]} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  )
}

function DataPointRow({
  documentId,
  definition,
  point,
}: {
  documentId: string
  definition: DataPointDefinition
  point: StoredDataPoint | undefined
}) {
  const router = useRouter()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(point?.value ?? '')
  const [pending, startTransition] = useTransition()

  function save() {
    startTransition(async () => {
      const result = await updateDataPoint({ documentId, key: definition.key, value: draft })
      if (!result.ok) return void toast.error(result.error)
      setEditing(false)
      router.refresh()
    })
  }

  return (
    <li className="flex flex-col gap-2 px-4 py-3 md:flex-row md:items-start md:gap-6">
      <div className="flex flex-col md:w-56 md:shrink-0">
        <span className="text-sm font-medium">{definition.label}</span>
        <span className="font-mono text-xs text-muted-foreground">{definition.key}</span>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        {editing ? (
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              save()
            }}
          >
            <label htmlFor={`dp-${definition.key}`} className="sr-only">
              {definition.label}
            </label>
            <Input
              id={`dp-${definition.key}`}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={2000}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Escape') setEditing(false)
              }}
            />
            <Button type="submit" size="icon" disabled={pending} aria-label="Save">
              {pending ? <Spinner /> : <Check aria-hidden="true" />}
            </Button>
            <Button type="button" size="icon" variant="ghost" onClick={() => setEditing(false)} aria-label="Cancel">
              <X aria-hidden="true" />
            </Button>
          </form>
        ) : (
          <div className="flex items-start gap-2">
            <span className={cn('min-w-0 flex-1 whitespace-pre-wrap break-words text-sm', !point?.value && 'italic text-muted-foreground')}>
              {point?.value ?? 'Not found'}
            </span>
            <ConfidenceTag point={point} />
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-7 shrink-0"
              onClick={() => {
                setDraft(point?.value ?? '')
                setEditing(true)
              }}
              aria-label={`Edit ${definition.label}`}
            >
              <Pencil className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        )}
        {point?.evidence && !editing ? (
          <blockquote className="border-l-2 border-brand/30 pl-3 text-xs leading-relaxed text-muted-foreground">
            {'"'}
            {point.evidence}
            {'"'}
            {point.page ? <span className="ml-1 not-italic">(p. {point.page})</span> : null}
          </blockquote>
        ) : null}
      </div>
    </li>
  )
}

function ConfidenceTag({ point }: { point: StoredDataPoint | undefined }) {
  if (!point?.value) return null
  if (point.edited) return <span className="shrink-0 rounded bg-brand-muted px-1.5 py-0.5 text-xs font-medium text-brand">Edited</span>
  if (!point.confidence) return null
  const styles = {
    high: 'bg-success-muted text-success',
    medium: 'bg-secondary text-secondary-foreground',
    low: 'bg-destructive/10 text-destructive',
  }[point.confidence]
  return <span className={cn('shrink-0 rounded px-1.5 py-0.5 text-xs font-medium capitalize', styles)}>{point.confidence}</span>
}
