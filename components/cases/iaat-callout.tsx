import Link from 'next/link'
import { ArrowRight, ClipboardCheck, ClipboardList, Sparkles } from 'lucide-react'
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
  sheet,
  filledAt,
}: {
  caseId: string
  href: string
  total: number
  read: number
  failed: number
  sheet: SheetState
  /** When the sheet was last generated, already formatted for the signed-in user. */
  filledAt: string | null
}) {
  const waiting = total - read - failed
  const hasDocuments = total > 0

  let status = 'Upload the case documents below, then generate the assessment.'
  if (hasDocuments) {
    status = `${read} of ${plural(total, 'document')} read`
    if (waiting > 0) status += `, ${waiting} still reading`
    if (failed > 0) status += `, ${failed} could not be read`
  }

  let sheetNote: string | null = null
  if (hasDocuments) {
    if (sheet === 'done') sheetNote = filledAt ? `Generated ${filledAt}. Ready to review.` : 'Generated. Ready to review.'
    else if (sheet === 'running') sheetNote = 'Generating now. This takes a few minutes.'
    else if (sheet === 'failed') sheetNote = 'The last attempt did not finish. Please try again.'
    else if (read === 0) sheetNote = 'Waiting for at least one document to finish reading.'
    else sheetNote = 'Not generated yet.'
  }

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
          <p className="max-w-prose leading-relaxed text-brand-foreground/80 text-pretty">
            Firm and adviser, advice details, client facts, objectives, expenditure and recommended products, filled in
            from this case&apos;s documents for you to review.
          </p>
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-brand-foreground/15 pt-3 text-sm">
            <span className="font-medium text-brand-foreground">{status}</span>
            {sheetNote ? (
              <>
                <span aria-hidden="true" className="text-brand-foreground/40">
                  |
                </span>
                <span className="text-brand-foreground/80">{sheetNote}</span>
              </>
            ) : null}
          </p>
        </div>
      </div>
      {hasDocuments ? (
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          {sheet === 'done' ? (
            <>
              <Button asChild className={PRIMARY}>
                <Link href={href}>
                  <ClipboardCheck aria-hidden="true" className="size-5" />
                  Review the assessment
                  <ArrowRight aria-hidden="true" className="size-5" />
                </Link>
              </Button>
              <DownloadButton
                caseId={caseId}
                variant="outline"
                className="h-12 border-brand-foreground/50 bg-transparent px-5 text-base text-brand-foreground hover:bg-brand-foreground/10 hover:text-brand-foreground focus-visible:border-brand-foreground focus-visible:ring-brand-foreground/60"
              />
            </>
          ) : sheet === 'running' ? (
            <Button asChild className={PRIMARY}>
              <Link href={href}>
                <Spinner className="size-5" />
                View progress
                <ArrowRight aria-hidden="true" className="size-5" />
              </Link>
            </Button>
          ) : (
            <Button asChild className={PRIMARY}>
              <Link href={href}>
                <Sparkles aria-hidden="true" className="size-5" />
                Generate the assessment
                <ArrowRight aria-hidden="true" className="size-5" />
              </Link>
            </Button>
          )}
        </div>
      ) : null}
    </section>
  )
}
