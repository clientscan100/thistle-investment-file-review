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

import type { OpenChecks } from '@/lib/documents/report'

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
  /** Sections still to check: ones that don't match the file's text, and ones with data read from images. Null until the file is read. */
  toCheck: OpenChecks | null
  gapCount: number
  createdAt: string
}

/** Failed reads first, then documents with sections to check or not extracted, then reading, then clean. */
function triageRank(d: DocumentRow) {
  if (d.status === 'failed') return 0
  if (d.status === 'done' && ((d.toCheck?.mismatch ?? 0) > 0 || (d.toCheck?.image ?? 0) > 0 || d.gapCount > 0)) return 1
  if (d.status === 'pending' || d.status === 'running') return 2
  return 3
}

export function DocumentsList({ clientId, caseId, documents }: { clientId: string; caseId: string; documents: DocumentRow[] }) {
  const inProgress = documents.some((d) => d.status === 'pending' || d.status === 'running')
  const live = useCaseStatus(caseId, inProgress, (s) => documentStatusKey(s.documents), documentStatusKey(documents))
  const liveProgress = (d: DocumentRow) => live?.documents.find((l) => l.id === d.id)?.progress ?? d.progress

  if (!documents.length) {
    return <p className="text-sm text-muted-foreground">No documents yet.</p>
  }

  // Stable sort: within each group the newest upload stays first.
  const sorted = [...documents].sort((a, b) => triageRank(a) - triageRank(b))

  return (
    <div id="case-documents-list" tabIndex={-1} className="scroll-mt-6 overflow-hidden rounded-lg border border-border bg-card">
    <div aria-hidden="true" className="hidden items-center border-b border-border bg-muted/50 text-xs font-medium uppercase tracking-wide text-muted-foreground sm:flex">
      <span className="flex min-w-0 flex-1 items-center gap-4 py-2 pl-4 pr-2">
        <span className="flex-1">Document</span>
        <span>Contents</span>
        <span className="w-20 text-right">Status</span>
      </span>
      <span className="shrink-0 pr-3">
        <span className="block w-10" />
      </span>
    </div>
    <ul className="flex flex-col divide-y divide-border">
      {sorted.map((d) => (
        <li key={d.id} className="flex items-center hover:bg-accent/60 focus-within:bg-accent/60">
          <Link
            href={`/dashboard/clients/${clientId}/cases/${caseId}/documents/${d.id}`}
            className="group flex min-w-0 flex-1 items-center gap-4 py-3 pl-4 pr-2 focus-visible:outline-none"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-brand-muted text-brand">
              <FileText className="size-4" aria-hidden="true" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium text-primary underline decoration-primary/50 underline-offset-4 group-hover:decoration-primary group-focus-visible:decoration-2" title={d.name}>{d.name}</span>
              <span className="text-sm text-muted-foreground">
                {fileKindLabel(d.mimeType)} · {formatBytes(d.sizeBytes)} · <DateText value={d.createdAt} />
              </span>
              {d.status === 'running' ? <ReadingProgress progress={liveProgress(d)} documentName={d.name} className="mt-2 max-w-md" /> : null}
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-4">
              <span className="sm:order-2 sm:flex sm:w-20 sm:justify-end">
                <ExtractionStatusBadge status={d.status} />
              </span>
              {d.status === 'done' ? (
                <span className="flex flex-wrap items-center justify-end gap-x-2 text-sm text-muted-foreground sm:order-1">
                  {d.extractedCount !== null ? <span>{d.extractedCount.toLocaleString('en-GB')} sections</span> : null}
                  {d.toCheck !== null ? (
                    d.toCheck.mismatch > 0 || d.toCheck.image > 0 ? (
                      <>
                        {d.toCheck.mismatch > 0 ? (
                          <span className="rounded-full border border-warning-foreground/30 bg-warning-muted px-2 py-0.5 text-xs font-semibold text-warning-foreground group-hover:border-warning-foreground/60">
                            {d.toCheck.mismatch.toLocaleString('en-GB')} {d.toCheck.mismatch === 1 ? "doesn't" : "don't"} match
                          </span>
                        ) : null}
                        {d.toCheck.image > 0 ? (
                          <span
                            className="rounded-full border border-border bg-muted px-2 py-0.5 text-xs font-medium text-foreground group-hover:border-foreground/30"
                            title="Tables, form fields and figures read from images, with no typed text to check them against"
                          >
                            {d.toCheck.image.toLocaleString('en-GB')} read from images
                          </span>
                        ) : null}
                      </>
                    ) : (
                      <span>
                        <span aria-hidden="true">· </span>nothing to check
                      </span>
                    )
                  ) : null}
                  {d.gapCount > 0 ? (
                    <span className="font-medium text-warning-foreground">
                      <span aria-hidden="true">· </span>
                      {d.gapCount.toLocaleString('en-GB')} not extracted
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
    </div>
  )
}
