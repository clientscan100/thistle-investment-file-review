import Link from 'next/link'
import { AlertTriangle, Loader2 } from 'lucide-react'
import type { Attention, AttentionCase } from '@/lib/attention'

type Item = { key: string; tone: 'problem' | 'working'; text: string; cases: AttentionCase[] }

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`
}

function buildItems(a: Attention): Item[] {
  const total = (list: AttentionCase[]) => list.reduce((sum, c) => sum + c.count, 0)
  const items: Item[] = []
  if (a.failedDocuments.length) {
    items.push({
      key: 'failed-docs',
      tone: 'problem',
      text: `${plural(total(a.failedDocuments), 'document', 'documents')} could not be read`,
      cases: a.failedDocuments,
    })
  }
  if (a.failedSheets.length) {
    items.push({
      key: 'failed-sheets',
      tone: 'problem',
      text: `${plural(a.failedSheets.length, 'assessment', 'assessments')} could not be generated`,
      cases: a.failedSheets,
    })
  }
  if (a.runningSheets.length) {
    items.push({
      key: 'running-sheets',
      tone: 'working',
      text: `${plural(a.runningSheets.length, 'assessment', 'assessments')} generating`,
      cases: a.runningSheets,
    })
  }
  if (a.readingDocuments.length) {
    items.push({
      key: 'reading-docs',
      tone: 'working',
      text: `${plural(total(a.readingDocuments), 'document', 'documents')} being read`,
      cases: a.readingDocuments,
    })
  }
  return items
}

export function AttentionStrip({ attention }: { attention: Attention }) {
  const items = buildItems(attention)
  if (items.length === 0) return null

  return (
    <section aria-labelledby="attention-heading" className="rounded-lg border bg-card p-4">
      <h2 id="attention-heading" className="mb-3 text-sm font-semibold">
        Needs attention
      </h2>
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.key} className="flex flex-col gap-1.5">
            <p className="flex items-center gap-2 text-sm font-medium">
              {item.tone === 'problem' ? (
                <AlertTriangle className="size-4 shrink-0 text-destructive" aria-hidden="true" />
              ) : (
                <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden="true" />
              )}
              {item.text}
            </p>
            <ul className="flex flex-wrap gap-2 pl-6">
              {item.cases.slice(0, 6).map((c) => (
                <li key={c.caseId}>
                  <Link
                    href={`/dashboard/clients/${c.clientId}/cases/${c.caseId}`}
                    className="inline-flex min-h-8 items-center rounded-md border bg-background px-2.5 text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {c.caseRef}
                  </Link>
                </li>
              ))}
              {item.cases.length > 6 ? (
                <li className="inline-flex min-h-8 items-center text-sm text-muted-foreground">
                  and {item.cases.length - 6} more
                </li>
              ) : null}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  )
}
