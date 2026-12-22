'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ReadingProgress } from '@/components/documents/reading-progress'
import { useCaseStatus } from '@/components/cases/use-case-status'
import type { ExtractionProgress } from '@/lib/documents/progress'
import type { ExtractionStatus } from '@/components/documents/extraction-status-badge'

export function DocumentContent({
  caseId,
  documentId,
  status,
  documentName,
  progress: rendered,
  content,
  truncated,
}: {
  caseId: string
  documentId: string
  status: ExtractionStatus
  documentName: string
  progress: ExtractionProgress | null
  content: string | null
  truncated: boolean
}) {
  const [copied, setCopied] = useState(false)
  const inProgress = status === 'pending' || status === 'running'
  const live = useCaseStatus(caseId, inProgress, (s) => s.documents.find((d) => d.id === documentId)?.status ?? 'missing', status)
  const progress = live?.documents.find((d) => d.id === documentId)?.progress ?? rendered

  if (inProgress) {
    return (
      <div className="flex flex-col gap-4 rounded-lg border border-border bg-card px-5 py-6 text-sm text-muted-foreground">
        <p role="status">
          {status === 'running' ? 'Reading the document. ' : 'Waiting to be read. '}
          This page updates when it is finished.
        </p>
        {status === 'running' ? <ReadingProgress progress={progress} documentName={documentName} className="max-w-md" /> : null}
      </div>
    )
  }
  if (!content) {
    return status === 'failed' ? null : <p className="text-sm text-muted-foreground">No content has been extracted yet.</p>
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(content!)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Could not copy. Select the text and copy it instead.')
    }
  }

  return (
    <section aria-labelledby="content-heading" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-4">
        <h2 id="content-heading" className="font-serif text-lg font-semibold text-brand">
          Extracted content
        </h2>
        <Button variant="outline" size="sm" onClick={copy}>
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy all'}
        </Button>
      </div>
      {truncated ? (
        <p role="status" className="rounded-md border border-border bg-muted px-4 py-3 text-sm text-foreground">
          This document is very long, so the extracted content stops part-way through. Split the file into smaller parts and upload them
          separately to capture the rest.
        </p>
      ) : null}
      <pre
        tabIndex={0}
        className="max-h-[70dvh] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-card p-5 font-mono text-sm leading-relaxed"
      >
        {content}
      </pre>
    </section>
  )
}
