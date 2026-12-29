import Link from 'next/link'
import { ArrowRight, ClipboardCheck, ClipboardList, FileSearch, Sparkles, Upload } from 'lucide-react'
import type { AssessmentReviewCounts } from '@/lib/iaat/summary-sheet'
import { DownloadButton } from '@/components/iaat/download-button'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'

/** Where the case's assessment is: not started, being generated, ready to review, or the last attempt failed. */
export type SheetState = 'none' | 'running' | 'failed' | 'done'

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

const PRIMARY =
  'h-12 shrink-0 bg-card px-6 text-base text-brand hover:bg-brand-muted focus-visible:border-brand-foreground focus-visible:ring-brand-foreground/60'

/** The case's main output: the IAAT sheet. Sits above the documents so it is the first thing on the page. */
export function IaatCallout({
  caseId,
  href,
  total,
  read,
  failed,
  flagged,
  canGenerate,
  sheet,
  filledAt,
  reviewCounts,
}: {
  caseId: string
  href: string
  total: number
  read: number
  failed: number
  flagged: number
  canGenerate: boolean
  sheet: SheetState
  filledAt: string | null
  reviewCounts: AssessmentReviewCounts | null
}) {
  const waiting = total - read - failed
  const incomplete = waiting > 0 || failed > 0
  const outstanding = reviewCounts ? reviewCounts.ready + reviewCounts.toDecide : null
  const checkDocuments = flagged > 0 || incomplete || !canGenerate
  const status = total === 0 ? 'No documents uploaded' : `${read} of ${plural(total, 'document')} read`
  const sheetNote = sheet === 'done'
    ? outstanding === null ? 'Generated' : outstanding ? `${plural(outstanding, 'item')} still to review` : 'Review complete'
    : sheet === 'running' ? 'Generating assessment'
    : sheet === 'failed' ? 'Last generation did not finish'
    : 'Assessment not generated'

  const nextAction = sheet === 'done'
    ? { href, label: outstanding === 0 ? 'Open the assessment' : 'Review the assessment', icon: ClipboardCheck }
    : sheet === 'running'
      ? { href, label: 'View progress', icon: Spinner }
      : total === 0
        ? { href: '#case-documents', label: 'Upload documents', icon: Upload }
        : checkDocuments
          ? { href: '#case-documents-list', label: flagged > 0 ? 'Check flagged sections' : 'View documents', icon: FileSearch }
          : { href, label: sheet === 'failed' ? 'Try generating again' : 'Generate the assessment', icon: Sparkles }
  const ActionIcon = nextAction.icon

  return (
    <section
      aria-labelledby="iaat-callout-heading"
      className="flex flex-col gap-5 rounded-lg bg-brand p-6 text-brand-foreground shadow-sm lg:flex-row lg:items-center lg:justify-between lg:gap-8 lg:p-7"
    >
      <div className="flex min-w-0 items-start gap-4">
        <span
          aria-hidden="true"
          className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground"
        >
          <ClipboardList className="size-6" />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-xs font-medium uppercase tracking-wide text-brand-foreground/70">Case output</p>
          <h2 id="iaat-callout-heading" className="font-serif text-xl font-semibold text-balance md:text-2xl">
            Investment Advice Assessment (IAAT)
          </h2>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-brand-foreground/90" role="status">
            <span>{status}</span>
            <span className="font-semibold">{sheetNote}</span>
            {sheet === 'done' && filledAt ? <span>Generated {filledAt}</span> : null}
          </p>
          {total === 0 && sheet !== 'done' ? (
            <p className="text-sm text-brand-foreground/90">Upload the case files to get started.</p>
          ) : null}
          {flagged > 0 ? (
            <p className="text-sm text-brand-foreground/90">{plural(flagged, 'document')} with flagged or missing sections. Open the filenames to check them.</p>
          ) : null}
          {incomplete ? (
            <p className="text-sm text-brand-foreground/90">
              {[waiting > 0 ? `${plural(waiting, 'document')} still reading` : '', failed > 0 ? `${failed} could not be read` : ''].filter(Boolean).join('; ')}.{' '}
              Only successfully read documents with extractable content can be used.
              {failed > 0 ? ' Open a failed document to retry.' : ''}
            </p>
          ) : null}
          {total > 0 && !incomplete && !canGenerate ? (
            <p className="text-sm text-brand-foreground/90">No readable content is available for the assessment. Check the documents or upload another file.</p>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 lg:max-w-64 lg:shrink-0 lg:flex-col lg:items-stretch">
        <Button asChild className={PRIMARY}>
          {nextAction.href.startsWith('#') ? (
            <a href={nextAction.href}>
              <ActionIcon aria-hidden="true" data-icon="inline-start" />
              {nextAction.label}
              <ArrowRight aria-hidden="true" data-icon="inline-end" />
            </a>
          ) : (
            <Link href={nextAction.href}>
              <ActionIcon aria-hidden="true" data-icon="inline-start" />
              {nextAction.label}
              <ArrowRight aria-hidden="true" data-icon="inline-end" />
            </Link>
          )}
        </Button>
        {sheet === 'done' && reviewCounts ? (
          <DownloadButton caseId={caseId} reviewCounts={reviewCounts} variant="secondary" className="h-12 px-5 text-base" />
        ) : null}
        {(sheet === 'none' || sheet === 'failed') && checkDocuments && canGenerate ? (
          <Button asChild variant="secondary" className="h-12 px-5 text-base">
            <Link href={href}>{incomplete ? 'Use read documents' : 'Generate the assessment'}</Link>
          </Button>
        ) : null}
      </div>
    </section>
  )
}
