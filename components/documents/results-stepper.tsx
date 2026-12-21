import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { resultsHref } from '@/lib/documents/results-link'

/** Steps through the results of files that were uploaded together. */
export function ResultsStepper({ caseHref, ids, currentId }: { caseHref: string; ids: string[]; currentId: string }) {
  const index = ids.indexOf(currentId)
  if (ids.length < 2 || index === -1) return null
  const previous = ids[index - 1]
  const next = ids[index + 1]

  return (
    <nav aria-label="Uploaded documents" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
      <p className="text-sm font-medium">
        Document {index + 1} of {ids.length} you uploaded
      </p>
      <div className="flex items-center gap-2">
        {previous ? (
          <Button asChild variant="outline" size="sm">
            <Link href={resultsHref(caseHref, previous, ids)}>
              <ChevronLeft aria-hidden="true" />
              Previous
            </Link>
          </Button>
        ) : null}
        {next ? (
          <Button asChild variant="outline" size="sm">
            <Link href={resultsHref(caseHref, next, ids)}>
              Next document
              <ChevronRight aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
      </div>
    </nav>
  )
}
