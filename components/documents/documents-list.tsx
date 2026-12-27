'use client'

import Link from 'next/link'
import { FileText } from 'lucide-react'
import { ExtractionStatusBadge, type ExtractionStatus } from '@/components/documents/extraction-status-badge'
import { ReadingProgress } from '@/components/documents/reading-progress'
import { DeleteDocumentButton } from '@/components/documents/delete-document-button'
import { useCaseStatus } from '@/components/cases/use-case-status'
import { documentStatusKey } from '@/lib/cases/status'
import { fileKindLabel } from '@/lib/documents/constants'
import type { ExtractionProgress } from '@/lib/documents/progress'
import { DateText } from '@/components/app/date-text'
import { formatBytes } from '@/lib/format'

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
  /** Number of extracted content sections. Null when no extraction report is available. */
  extractedCount: number | null
  /** Sections that did not match the file's text or were read by AI only. Null until the file is read. */
  toCheck: number | null
  gapCount: number
  createdAt: string
}

export function DocumentsList({ clientId, caseId, documents }: { clientId: string; caseId: string; documents: DocumentRow[] }) {
  const inProgress = documents.some((d) => d.status === 'pending' || d.status === 'running')
  const live = useCaseStatus(caseId, inProgress, (s) => documentStatusKey(s.documents), documentStatusKey(documents))
  const liveProgress = (d: DocumentRow) => live?.documents.find((l) => l.id === d.id)?.progress ?? d.progress

  if (!documents.length) {
    return <p className="text-sm text-muted-foreground">No documents yet.</p>
  }

  return (
    <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
      {documents.map((d) => (
        <li key={d.id} className="flex items-center hover:bg-accent/60 focus-within:bg-accent/60">
          <Link
            href={`/dashboard/clients/${clientId}/cases/${caseId}/documents/${d.id}`}
            className="flex min-w-0 flex-1 items-center gap-4 py-3 pl-4 pr-2 focus-visible:outline-none"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-brand-muted text-brand">
              <FileText className="size-4" aria-hidden="true" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium">{d.name}</span>
              <span className="text-xs text-muted-foreground">
                {fileKindLabel(d.mimeType)} · {formatBytes(d.sizeBytes)} · <DateText value={d.createdAt} />
              </span>
              {d.status === 'running' ? <ReadingProgress progress={liveProgress(d)} documentName={d.name} className="mt-2 max-w-md" /> : null}
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1">
              <ExtractionStatusBadge status={d.status} />
              {d.status === 'done' ? (
                <span className="flex flex-wrap items-center justify-end gap-2 text-xs text-muted-foreground">
                  {d.extractedCount !== null ? (
                    <span className="rounded-md border border-border bg-card px-2 py-0.5 font-medium text-foreground">
                      {d.extractedCount} sections extracted
                    </span>
                  ) : null}
                  {d.toCheck !== null ? (
                    d.toCheck > 0 ? (
                      <span className="rounded-md border border-warning/40 bg-warning-muted px-2 py-0.5 font-medium text-warning-foreground">
                        {d.toCheck} to check
                      </span>
                    ) : (
                      <span className="rounded-md border border-border bg-card px-2 py-0.5 font-medium text-foreground">Nothing to check</span>
                    )
                  ) : null}
                  {d.gapCount > 0 ? (
                    <span className="rounded-md border border-warning/40 bg-warning-muted px-2 py-0.5 font-medium text-warning-foreground">
                      {d.gapCount} not extracted
                    </span>
                  ) : d.toCheck === null ? (
                    <span>{d.characterCount.toLocaleString('en-GB')} characters</span>
                  ) : null}
                </span>
              ) : null}
            </span>
          </Link>
          <span className="shrink-0 pr-3">
            <DeleteDocumentButton
              documentId={d.id}
              documentName={d.name}
              disabled={d.status === 'pending' || d.status === 'running'}
            />
          </span>
        </li>
      ))}
    </ul>
  )
}
