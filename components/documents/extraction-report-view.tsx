'use client'

import { useMemo, useState } from 'react'
import { AlertTriangle, Check, Copy, ScanText, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { BlockMarkdown } from '@/components/documents/block-markdown'
import { ConfidenceBadge } from '@/components/documents/confidence-badge'
import {
  GAP_ADVICE,
  GAP_LABEL,
  REVIEW_THRESHOLD,
  confidenceBand,
  confirmedShare,
  formatConfidence,
  type ExtractedBlock,
  type ExtractionGap,
  type ExtractionReport,
  type GapKind,
} from '@/lib/documents/report'
import { cn } from '@/lib/utils'

type Filter = 'all' | 'review' | 'confirmed' | 'unconfirmed'

const KIND_LABEL: Record<ExtractedBlock['kind'], string> = {
  heading: 'Heading',
  paragraph: 'Text',
  table: 'Table',
  list: 'List',
  figure: 'Image or chart',
  form_field: 'Form field',
  signature: 'Signature',
  header_footer: 'Header or footer',
  other: 'Other',
}

export function ExtractionReportView({ report, copyText }: { report: ExtractionReport; copyText: string | null }) {
  const { stats } = report
  const band = confidenceBand(stats.overallConfidence)
  const confirmed = confirmedShare(report.blocks)
  const nothingToCompare = confirmed === 0 && stats.pagesChecked === 0
  const [copied, setCopied] = useState(false)

  async function copy() {
    if (!copyText) return
    try {
      await navigator.clipboard.writeText(copyText)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Could not copy. Select the text and copy it instead.')
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section aria-label="Extraction summary" className="grid gap-3 md:grid-cols-4">
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4 md:col-span-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Overall confidence</p>
          <p className="font-serif text-4xl font-semibold tabular-nums text-brand">{formatConfidence(stats.overallConfidence)}</p>
          <div
            role="meter"
            aria-label="Overall confidence"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(stats.overallConfidence * 100)}
            className="h-1.5 overflow-hidden rounded-full bg-muted"
          >
            <div
              className={cn('h-full rounded-full', band === 'review' ? 'bg-warning' : 'bg-success')}
              style={{ width: `${Math.round(stats.overallConfidence * 100)}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {band === 'high' ? 'Very reliable.' : band === 'good' ? 'Reliable. Check the flagged items.' : 'Check the flagged items before relying on this.'}
          </p>
        </div>
        <Stat
          icon={<ShieldCheck className="size-4" aria-hidden="true" />}
          label="Confirmed against the file"
          value={nothingToCompare ? 'N/A' : formatConfidence(confirmed)}
          hint={
            nothingToCompare
              ? 'Scan or image: the file has no text of its own to compare with'
              : "Share of the text that matches the file's own text. Logos, images and very short headings are not compared"
          }
        />
        <Stat
          icon={<ScanText className="size-4" aria-hidden="true" />}
          label="Sections to check"
          value={String(stats.reviewBlocks)}
          hint={`Below ${Math.round(REVIEW_THRESHOLD * 100)}% confidence, out of ${stats.blocks.toLocaleString('en-GB')} sections`}
          warn={stats.reviewBlocks > 0}
        />
        <Stat
          icon={<AlertTriangle className="size-4" aria-hidden="true" />}
          label="Could not be extracted"
          value={String(stats.gaps)}
          hint={stats.gaps === 0 ? 'No gaps were detected' : 'Listed in the Not extracted tab'}
          warn={stats.gaps > 0}
        />
      </section>

      <Tabs defaultValue={stats.gaps > 0 ? 'gaps' : 'content'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList variant="line" aria-label="Extraction results">
            <TabsTrigger value="content">Extracted content</TabsTrigger>
            <TabsTrigger value="gaps">
              Not extracted
              <span
                className={cn(
                  'rounded-full px-1.5 text-xs tabular-nums',
                  report.gaps.length > 0 ? 'bg-warning-muted text-warning-foreground' : 'bg-muted text-muted-foreground',
                )}
              >
                {report.gaps.length}
              </span>
            </TabsTrigger>
            {report.pages.length > 0 ? <TabsTrigger value="pages">Pages</TabsTrigger> : null}
          </TabsList>
          {copyText ? (
            <Button variant="outline" size="sm" onClick={copy}>
              {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
              {copied ? 'Copied' : 'Copy all text'}
            </Button>
          ) : null}
        </div>

        <TabsContent value="content" className="pt-4">
          <ContentTab blocks={report.blocks} />
        </TabsContent>
        <TabsContent value="gaps" className="pt-4">
          <GapsTab gaps={report.gaps} />
        </TabsContent>
        {report.pages.length > 0 ? (
          <TabsContent value="pages" className="pt-4">
            <PagesTab report={report} />
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  )
}

function Stat({
  icon,
  label,
  value,
  hint,
  warn,
}: {
  icon: React.ReactNode
  label: string
  value: string
  hint: string
  warn?: boolean
}) {
  return (
    <div className={cn('flex flex-col gap-2 rounded-lg border p-4', warn ? 'border-warning/40 bg-warning-muted' : 'border-border bg-card')}>
      <p className={cn('flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide', warn ? 'text-warning-foreground' : 'text-muted-foreground')}>
        {icon}
        {label}
      </p>
      <p className={cn('font-serif text-4xl font-semibold tabular-nums', warn ? 'text-warning-foreground' : 'text-brand')}>{value}</p>
      <p className={cn('text-xs text-pretty', warn ? 'text-warning-foreground' : 'text-muted-foreground')}>{hint}</p>
    </div>
  )
}

function ContentTab({ blocks }: { blocks: ExtractedBlock[] }) {
  const [filter, setFilter] = useState<Filter>('all')
  const counts = useMemo(
    () => ({
      all: blocks.length,
      review: blocks.filter((b) => b.confidence < REVIEW_THRESHOLD).length,
      confirmed: blocks.filter((b) => b.verified).length,
      unconfirmed: blocks.filter((b) => !b.verified).length,
    }),
    [blocks],
  )
  const visible = useMemo(
    () =>
      blocks.filter((b) => {
        if (filter === 'review') return b.confidence < REVIEW_THRESHOLD
        if (filter === 'confirmed') return b.verified
        if (filter === 'unconfirmed') return !b.verified
        return true
      }),
    [blocks, filter],
  )

  const filters: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'review', label: 'Needs checking' },
    { id: 'confirmed', label: 'Confirmed' },
    { id: 'unconfirmed', label: 'Not confirmed' },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Filter sections" className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              filter === f.id ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:bg-accent',
            )}
          >
            {f.label}
            <span className="tabular-nums opacity-80">{counts[f.id]}</span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="rounded-lg border border-border bg-card px-4 py-6 text-sm text-muted-foreground">Nothing matches this filter.</p>
      ) : (
        <ol className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {visible.map((b) => (
            <BlockRow key={b.id} block={b} />
          ))}
        </ol>
      )}
    </div>
  )
}

function BlockRow({ block }: { block: ExtractedBlock }) {
  const needsCheck = block.confidence < REVIEW_THRESHOLD
  return (
    <li className={cn('flex flex-col gap-2 px-4 py-3 md:flex-row md:gap-4', needsCheck && 'bg-warning-muted/60')}>
      <div className="flex shrink-0 flex-row flex-wrap items-center gap-2 md:w-40 md:flex-col md:items-start md:gap-1.5">
        <ConfidenceBadge value={block.confidence} />
        <span className="text-xs text-muted-foreground">
          {block.page !== null ? `Page ${block.page} · ` : ''}
          {KIND_LABEL[block.kind]}
        </span>
        <span className="text-xs text-muted-foreground">
          {block.origin === 'file_text' ? 'From file text' : block.verified ? 'Read by AI, confirmed' : 'Read by AI, not confirmed'}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <BlockMarkdown>{block.markdown}</BlockMarkdown>
        {needsCheck && block.note ? <p className="mt-2 text-xs text-warning-foreground">{block.note}</p> : null}
      </div>
    </li>
  )
}

function GapsTab({ gaps }: { gaps: ExtractionGap[] }) {
  const groups = useMemo(() => {
    const map = new Map<GapKind, ExtractionGap[]>()
    for (const g of gaps) map.set(g.kind, [...(map.get(g.kind) ?? []), g])
    return [...map.entries()]
  }, [gaps])

  if (gaps.length === 0) {
    return (
      <div className="flex items-start gap-3 rounded-lg border border-border bg-card px-4 py-5 text-sm">
        <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
        <p className="text-pretty">
          No gaps were detected. Every page and image was read, and nothing in the file&apos;s own text was missing from the extraction.
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {groups.map(([kind, items]) => (
        <section key={kind} className="overflow-hidden rounded-lg border border-border bg-card">
          <header className="flex flex-col gap-1 border-b border-border bg-warning-muted px-4 py-3 text-warning-foreground">
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <AlertTriangle className="size-4" aria-hidden="true" />
              {GAP_LABEL[kind]}
              <span className="font-normal tabular-nums">({items.length})</span>
            </h3>
            <p className="text-xs text-pretty">{GAP_ADVICE[kind]}</p>
          </header>
          <ul className="divide-y divide-border">
            {items.map((g) => (
              <li key={g.id} className="flex flex-col gap-0.5 px-4 py-3">
                <p className="text-xs font-medium text-muted-foreground">
                  {g.page !== null ? `Page ${g.page} · ` : ''}
                  {g.location}
                </p>
                <p className="text-sm text-pretty">{g.description}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function PagesTab({ report }: { report: ExtractionReport }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">Confidence and cross-check result for each page</caption>
        <thead>
          <tr className="border-b border-border bg-muted/60">
            <th scope="col" className="px-4 py-2 font-semibold">Page</th>
            <th scope="col" className="px-4 py-2 font-semibold">Confidence</th>
            <th scope="col" className="px-4 py-2 font-semibold">Sections</th>
            <th scope="col" className="px-4 py-2 font-semibold">Cross-check against file text</th>
          </tr>
        </thead>
        <tbody>
          {report.pages.map((p) => (
            <tr key={p.page} className="border-b border-border/60 last:border-0">
              <td className="px-4 py-2 tabular-nums">{p.page}</td>
              <td className="px-4 py-2">
                <ConfidenceBadge value={p.confidence} />
              </td>
              <td className="px-4 py-2 tabular-nums">{p.blocks}</td>
              <td className="px-4 py-2 text-muted-foreground">
                {p.checked
                  ? p.coverage !== null
                    ? `${Math.round(p.coverage * 100)}% of the file's text found`
                    : 'Checked'
                  : 'No text layer, so this page is a scan and was read by AI only'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
