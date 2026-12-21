'use client'

import Link from 'next/link'
import { FileText } from 'lucide-react'
import { ConfidenceBadge } from '@/components/documents/confidence-badge'
import { ExtractionStatusBadge, type ExtractionStatus } from '@/components/documents/extraction-status-badge'
import { ReadingProgress } from '@/components/documents/reading-progress'
import { useRefreshWhile } from '@/components/documents/use-refresh-while'
import { fileKindLabel } from '@/lib/documents/constants'
import type { ExtractionProgress } from '@/lib/documents/progress'
import { formatBytes, formatDate } from '@/lib/format'

export type DocumentRow = {
  id: string
  name: string
  mimeType: string
  sizeBytes: number
  status: ExtractionStatus
  progress: ExtractionProgress | null
  error: string | null
  characterCount: number
  truncated: boolean
  confidence: number | null
  gapCount: number
  createdAt: string
}

export function DocumentsList({ clientId, caseId, documents }: { clientId: string; caseId: string; documents: DocumentRow[] }) {
  const inProgress = documents.some((d) => d.status === 'pending' || d.status === 'running')

  useRefreshWhile(inProgress)

  if (!documents.length) {
    return <p className="text-sm text-muted-foreground">No documents yet.</p>
  }

  return (
    <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
      {documents.map((d) => (
        <li key={d.id}>
          <Link
            href={`/dashboard/clients/${clientId}/cases/${caseId}/documents/${d.id}`}
            className="flex items-center gap-4 px-4 py-3 hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:outline-none"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-brand-muted text-brand">
              <FileText className="size-4" aria-hidden="true" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium">{d.name}</span>
              <span className="text-xs text-muted-foreground">
                {fileKindLabel(d.mimeType)} · {formatBytes(d.sizeBytes)} · {formatDate(d.createdAt)}
              </span>
              {d.status === 'running' ? <ReadingProgress progress={d.progress} documentName={d.name} className="mt-2 max-w-md" /> : null}
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1">
              <ExtractionStatusBadge status={d.status} />
              {d.status === 'done' ? (
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  {d.confidence !== null ? <ConfidenceBadge value={d.confidence} /> : null}
                  {d.gapCount > 0 ? (
                    <span className="rounded-md border border-warning/40 bg-warning-muted px-2 py-0.5 font-medium text-warning-foreground">
                      {d.gapCount} not extracted
                    </span>
                  ) : d.confidence === null ? (
                    <span>{d.characterCount.toLocaleString('en-GB')} characters</span>
                  ) : null}
                </span>
              ) : null}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
