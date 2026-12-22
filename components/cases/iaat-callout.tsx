import Link from 'next/link'
import { ArrowRight, ClipboardList } from 'lucide-react'
import { Button } from '@/components/ui/button'

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

/** The case's main output: the IAAT sheet. Sits above the documents so it is the first thing on the page. */
export function IaatCallout({
  href,
  total,
  read,
  failed,
}: {
  href: string
  total: number
  read: number
  failed: number
}) {
  const waiting = total - read - failed
  const hasDocuments = total > 0

  let status = 'Upload the case documents below, then open the sheet.'
  if (hasDocuments) {
    status = `${read} of ${plural(total, 'document')} read`
    if (waiting > 0) status += `, ${waiting} still reading`
    if (failed > 0) status += `, ${failed} could not be read`
  }

  return (
    <section
      aria-labelledby="iaat-callout-heading"
      className="flex flex-col gap-5 rounded-lg bg-brand p-6 text-brand-foreground shadow-sm md:flex-row md:items-center md:justify-between md:gap-8 md:p-7"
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
          <p className="leading-relaxed text-brand-foreground/80 text-pretty">
            Firm and adviser, advice details, client facts, objectives, expenditure and recommended products, filled in
            from this case&apos;s documents for you to review.
          </p>
          <p className="pt-1 text-sm font-medium text-brand-foreground">{status}</p>
        </div>
      </div>
      {hasDocuments ? (
        <Button
          asChild
          className="h-12 shrink-0 bg-card px-6 text-base text-brand hover:bg-brand-muted focus-visible:border-brand-foreground focus-visible:ring-brand-foreground/60"
        >
          <Link href={href}>
            Open the assessment
            <ArrowRight aria-hidden="true" className="size-5" />
          </Link>
        </Button>
      ) : null}
    </section>
  )
}
