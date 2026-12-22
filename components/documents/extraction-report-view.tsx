'use client'

import { useMemo, useState } from 'react'
import { AlertTriangle, Check, Copy, ImageIcon, Info, ScanText, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { InfoTip } from '@/components/common/info-tip'
import { BlockMarkdown } from '@/components/documents/block-markdown'
import {
  GAP_ADVICE,
  GAP_LABEL,
  isOlderPdfReading,
  needsChecking,
  normalizeReport,
  verificationLabel,
  type ExtractedBlock,
  type ExtractionGap,
  type ExtractionMethod,
  type ExtractionReport,
  type GapKind,
  type Verification,
} from '@/lib/documents/report'
import { cn } from '@/lib/utils'

type Filter = 'all' | 'review' | Verification
type Tab = 'content' | 'gaps' | 'pages'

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

function pageList(pages: number[]) {
  return `${pages.length === 1 ? 'Page' : 'Pages'} ${pages.join(', ')}`
}

export function ExtractionReportView({ report: stored, copyText }: { report: ExtractionReport; copyText: string | null }) {
  const report = useMemo(() => normalizeReport(stored), [stored])
  const { blocks, method } = report
  const older = isOlderPdfReading(stored)
  const [copied, setCopied] = useState(false)
  const [tab, setTab] = useState<Tab>('content')
  const [filter, setFilter] = useState<Filter>('all')

  const toCheck = blocks.filter(needsChecking).length
  const fromText = blocks.filter((b) => b.verification === 'from_pdf_text').length
  const imageOnlyPages = report.pages.filter((p) => p.type === 'image_only').map((p) => p.page)
  const showPageCard = report.pages.length > 0
  const textLabel = verificationLabel('from_pdf_text', method)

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

  function showFlagged() {
    setFilter('review')
    setTab('content')
  }

  return (
    <div className="flex flex-col gap-6">
      {older ? (
        <div role="note" className="flex items-start gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <p className="text-pretty">
            This PDF was read with an earlier method, so its sections can&apos;t be matched against the file&apos;s own text. Use <strong>Read again</strong> to read it straight from that text.
          </p>
        </div>
      ) : null}

      <section aria-label="Extraction summary" className={cn('grid gap-3 md:grid-cols-2', showPageCard ? 'xl:grid-cols-4' : 'xl:grid-cols-3')}>
        <Stat
          icon={<ScanText className="size-4" aria-hidden="true" />}
          label="Needs checking"
          value={String(toCheck)}
          hint={
            toCheck === 0
              ? 'Nothing needs checking'
              : `Mismatch, or read by AI only, out of ${blocks.length.toLocaleString('en-GB')} sections. Show them`
          }
          warn={toCheck > 0}
          onClick={toCheck > 0 ? showFlagged : undefined}
        />
        <Stat
          icon={<ShieldCheck className="size-4" aria-hidden="true" />}
          label={method === 'pdf' || method === 'image' ? 'Read from PDF text' : 'Read from file text'}
          value={String(fromText)}
          hint={
            fromText === 0
              ? 'None. There was no text in the file to copy, so everything was read by AI'
              : `of ${blocks.length.toLocaleString('en-GB')} sections, copied exactly from the file's own text`
          }
          info={
            <InfoTip label="About reading from the file's text">
              <p>Many files hold selectable text as well as what you see on the page. For those pages FileTrace copies that text exactly. The AI only groups it into sections.</p>
              <p>
                <strong>{textLabel}:</strong> the section is the file&apos;s own text, or every table cell was found in it.
              </p>
              <p>
                <strong>Mismatch:</strong> a table cell was not found in the page&apos;s text. Compare it with the original.
              </p>
              <p>
                <strong>AI read - not verified:</strong> scanned or image pages. The text was read by AI and there is nothing to check it against.
              </p>
              <p>
                <strong>Image - described by AI:</strong> a picture or chart described by AI and not checked.
              </p>
            </InfoTip>
          }
        />
        {showPageCard ? (
          <Stat
            icon={<ImageIcon className="size-4" aria-hidden="true" />}
            label="Image-only pages"
            value={String(imageOnlyPages.length)}
            hint={
              imageOnlyPages.length === 0
                ? 'None. Every page had its own text'
                : `${pageList(imageOnlyPages)}: scans or images, read by AI with nothing to check against`
            }
            warn={imageOnlyPages.length > 0}
          />
        ) : null}
        <Stat
          icon={<AlertTriangle className="size-4" aria-hidden="true" />}
          label="Could not be extracted"
          value={String(report.stats.gaps)}
          hint={report.stats.gaps === 0 ? 'No gaps were detected' : 'Listed in the Not extracted tab'}
          warn={report.stats.gaps > 0}
        />
      </section>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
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
          <ContentTab blocks={blocks} method={method} filter={filter} onFilter={setFilter} />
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
  info,
  warn,
  onClick,
}: {
  icon: React.ReactNode
  label: string
  value: string
  hint: string
  info?: React.ReactNode
  warn?: boolean
  onClick?: () => void
}) {
  const body = (
    <>
      <div className={cn('flex items-center justify-between gap-2', warn ? 'text-warning-foreground' : 'text-muted-foreground')}>
        <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide">
          {icon}
          {label}
        </p>
        {info}
      </div>
      <p className={cn('font-serif text-4xl font-semibold tabular-nums', warn ? 'text-warning-foreground' : 'text-brand')}>{value}</p>
      <p className={cn('text-xs text-pretty', warn ? 'text-warning-foreground' : 'text-muted-foreground')}>{hint}</p>
    </>
  )
  const frame = cn('flex flex-col gap-2 rounded-lg border p-4', warn ? 'border-warning/40 bg-warning-muted' : 'border-border bg-card')

  if (!onClick) return <div className={frame}>{body}</div>
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(frame, 'text-left transition-colors hover:border-warning focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring')}
    >
      {body}
    </button>
  )
}

function ContentTab({
  blocks,
  method,
  filter,
  onFilter,
}: {
  blocks: ExtractedBlock[]
  method: ExtractionMethod
  filter: Filter
  onFilter: (filter: Filter) => void
}) {
  const counts = useMemo<Record<Filter, number>>(
    () => ({
      all: blocks.length,
      review: blocks.filter(needsChecking).length,
      from_pdf_text: blocks.filter((b) => b.verification === 'from_pdf_text').length,
      mismatch: blocks.filter((b) => b.verification === 'mismatch').length,
      ai_read_unverified: blocks.filter((b) => b.verification === 'ai_read_unverified').length,
      image_described: blocks.filter((b) => b.verification === 'image_described').length,
    }),
    [blocks],
  )
  const visible = useMemo(() => {
    const list = blocks.filter((b) => (filter === 'all' ? true : filter === 'review' ? needsChecking(b) : b.verification === filter))
    // The AI's own score is only used to put the shakiest sections first when checking.
    return filter === 'review' ? [...list].sort((a, b) => a.confidence - b.confidence) : list
  }, [blocks, filter])

  const filters: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'review', label: 'Needs checking' },
    { id: 'from_pdf_text', label: verificationLabel('from_pdf_text', method) },
    { id: 'mismatch', label: verificationLabel('mismatch', method) },
    { id: 'ai_read_unverified', label: verificationLabel('ai_read_unverified', method) },
    { id: 'image_described', label: verificationLabel('image_described', method) },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Filter sections" className="flex flex-wrap gap-2">
        {filters
          .filter((f) => f.id === 'all' || f.id === 'review' || counts[f.id] > 0)
          .map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filter === f.id}
              onClick={() => onFilter(f.id)}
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
            <BlockRow key={b.id} block={b} method={method} />
          ))}
        </ol>
      )}
    </div>
  )
}

function VerificationBadge({ verification, method }: { verification: Verification; method: ExtractionMethod }) {
  const Icon = verification === 'from_pdf_text' ? ShieldCheck : verification === 'image_described' ? ImageIcon : AlertTriangle
  return (
    <span
      className={cn(
        'inline-flex w-fit items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium',
        verification === 'mismatch' && 'border-destructive/50 bg-destructive/10 text-foreground',
        verification === 'ai_read_unverified' && 'border-warning/40 bg-warning-muted text-warning-foreground',
        (verification === 'from_pdf_text' || verification === 'image_described') && 'border-border bg-card text-foreground',
      )}
    >
      <Icon
        className={cn('size-3.5', verification === 'from_pdf_text' && 'text-success', verification === 'mismatch' && 'text-destructive')}
        aria-hidden="true"
      />
      {verificationLabel(verification, method)}
    </span>
  )
}

function BlockRow({ block, method }: { block: ExtractedBlock; method: ExtractionMethod }) {
  const lines =
    block.lineStart !== null && block.lineEnd !== null ? (block.lineStart === block.lineEnd ? `Line ${block.lineStart}` : `Lines ${block.lineStart} to ${block.lineEnd}`) : null
  return (
    <li
      className={cn(
        'flex flex-col gap-2 px-4 py-3 md:flex-row md:gap-4',
        block.verification === 'mismatch' && 'bg-destructive/5',
        block.verification === 'ai_read_unverified' && 'bg-warning-muted/60',
      )}
    >
      <div className="flex shrink-0 flex-row flex-wrap items-center gap-2 md:w-44 md:flex-col md:items-start md:gap-1.5">
        <VerificationBadge verification={block.verification} method={method} />
        <span className="text-xs text-muted-foreground">
          {block.page !== null ? `Page ${block.page} · ` : ''}
          {KIND_LABEL[block.kind]}
          {lines ? ` · ${lines}` : ''}
        </span>
        <span className="text-xs text-muted-foreground">
          {block.source === 'ai_vision' ? 'Read by AI' : block.source === 'pdf_text' ? "The PDF's own text" : "The file's own text"}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <BlockMarkdown>{block.markdown}</BlockMarkdown>
        {block.mismatchDetail ? <p className="mt-2 text-xs font-medium text-foreground">{block.mismatchDetail}</p> : null}
        {block.note ? <p className="mt-2 text-xs text-muted-foreground">{block.note}</p> : null}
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
        <p className="text-pretty">No gaps were detected. Every page and image was read.</p>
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
        <caption className="sr-only">How each page was read</caption>
        <thead>
          <tr className="border-b border-border bg-muted/60">
            <th scope="col" className="px-4 py-2 font-semibold">Page</th>
            <th scope="col" className="px-4 py-2 font-semibold">How it was read</th>
            <th scope="col" className="px-4 py-2 font-semibold">Sections</th>
            <th scope="col" className="px-4 py-2 font-semibold">Need checking</th>
          </tr>
        </thead>
        <tbody>
          {report.pages.map((p) => {
            const onPage = report.blocks.filter((b) => b.page === p.page)
            const flagged = onPage.filter(needsChecking).length
            return (
              <tr key={p.page} className="border-b border-border/60 last:border-0">
                <td className="px-4 py-2 tabular-nums">{p.page}</td>
                <td className="px-4 py-2 text-muted-foreground">
                  {p.type === 'digital'
                    ? "Digital page: text copied from the file's own text"
                    : p.type === 'image_only'
                      ? 'Scan or image page: read by AI, with nothing to check it against'
                      : 'Read by AI'}
                </td>
                <td className="px-4 py-2 tabular-nums">{p.blocks}</td>
                <td className={cn('px-4 py-2 tabular-nums', flagged > 0 && 'font-medium text-warning-foreground')}>{flagged}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
