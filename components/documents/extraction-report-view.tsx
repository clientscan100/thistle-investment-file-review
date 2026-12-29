'use client'

import { useMemo, useOptimistic, useState, useTransition } from 'react'
import { AlertTriangle, ArrowDown, Check, CheckCheck, Copy, FileSearch, ImageIcon, Info, ScanText, ShieldCheck, Undo2 } from 'lucide-react'
import { toast } from 'sonner'
import { setBlocksChecked } from '@/app/actions/documents'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { InfoTip } from '@/components/common/info-tip'
import { BlockMarkdown } from '@/components/documents/block-markdown'
import { useDocumentViewer } from '@/components/documents/document-viewer'
import {
  GAP_ADVICE,
  GAP_LABEL,
  checkReason,
  isOlderPdfReading,
  isOpenToCheck,
  needsChecking,
  normalizeReport,
  verificationLabel,
  type BlockCheck,
  type BlockChecks,
  type ExtractedBlock,
  type ExtractionGap,
  type ExtractionMethod,
  type ExtractionReport,
  type GapKind,
  type Verification,
} from '@/lib/documents/report'
import { DateText } from '@/components/app/date-text'
import { cn } from '@/lib/utils'

type Filter = 'all' | 'review' | 'checked' | Verification
type Tab = 'content' | 'gaps' | 'pages'
type SetChecked = (ids: number[], checked: boolean) => void
type ViewPage = ((page: number) => void) | null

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

export function ExtractionReportView({
  report: stored,
  copyText,
  documentId,
  checks: storedChecks,
}: {
  report: ExtractionReport
  copyText: string | null
  documentId: string
  checks: BlockChecks
}) {
  const report = useMemo(() => normalizeReport(stored), [stored])
  const { blocks, method } = report
  const older = isOlderPdfReading(stored)
  const [copied, setCopied] = useState(false)
  const [tab, setTab] = useState<Tab>('content')
  const [filter, setFilter] = useState<Filter>(() => (blocks.some((b) => isOpenToCheck(b, storedChecks)) ? 'review' : 'all'))
  const viewer = useDocumentViewer()
  const [, startTransition] = useTransition()

  // Shows a tick straight away. It is replaced by the saved record once the server answers, or dropped if saving fails.
  const [checks, applyChange] = useOptimistic(storedChecks, (current: BlockChecks, change: { ids: number[]; checked: boolean }) => {
    const next = { ...current }
    const entry: BlockCheck = { by: '', name: 'you', at: new Date().toISOString() }
    for (const id of change.ids) {
      if (change.checked) next[String(id)] = entry
      else delete next[String(id)]
    }
    return next
  })

  const setChecked: SetChecked = (ids, checked) => {
    if (ids.length === 0) return
    startTransition(async () => {
      applyChange({ ids, checked })
      const result = await setBlocksChecked({ documentId, blockIds: ids, checked })
      if (!result.ok) toast.error(result.error)
    })
  }
  // Only a PDF has pages the viewer can jump to.
  const viewPage: ViewPage = viewer && method === 'pdf' ? (page) => viewer.open(page) : null

  const flagged = blocks.filter(needsChecking)
  const checkedCount = flagged.filter((b) => checks[String(b.id)]).length
  const remaining = flagged.length - checkedCount
  const openMismatches = blocks.filter((b) => checkReason(b) === 'mismatch' && !checks[String(b.id)]).length
  const openImageReads = remaining - openMismatches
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
    setFilter(remaining > 0 ? 'review' : 'checked')
    setTab('content')
  }

  const openParts = [
    openMismatches > 0 ? `${openMismatches.toLocaleString('en-GB')} ${openMismatches === 1 ? "doesn't" : "don't"} match the file's text` : null,
    openImageReads > 0 ? `${openImageReads.toLocaleString('en-GB')} with data read from images` : null,
  ].filter(Boolean)
  const needsHint =
    flagged.length === 0
      ? 'Nothing needs checking'
      : remaining === 0
        ? `All ${flagged.length.toLocaleString('en-GB')} checked. Show them`
        : `${openParts.join(' · ')}${checkedCount > 0 ? ` · ${checkedCount.toLocaleString('en-GB')} checked` : ''}. Show them`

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
          value={String(remaining)}
          hint={needsHint}
          warn={openMismatches > 0}
          onClick={flagged.length > 0 ? showFlagged : undefined}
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
                <strong>{verificationLabel('ai_read_unverified', method)}:</strong> text the AI read from a scan or a picture in the file. There is no typed text to compare it with.
                Tables, form fields and anything with a figure in it are counted under Needs checking. Headings, headers and footers are shown but not counted.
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
          <ContentTab
            blocks={blocks}
            method={method}
            checks={checks}
            filter={filter}
            onFilter={setFilter}
            onSetChecked={setChecked}
            onViewPage={viewPage}
          />
        </TabsContent>
        <TabsContent value="gaps" className="pt-4">
          <GapsTab gaps={report.gaps} />
        </TabsContent>
        {report.pages.length > 0 ? (
          <TabsContent value="pages" className="pt-4">
            <PagesTab report={report} checks={checks} onSetChecked={setChecked} onViewPage={viewPage} />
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
      <p className={cn('text-sm text-pretty', warn ? 'text-warning-foreground' : 'text-muted-foreground')}>{hint}</p>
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
  checks,
  filter,
  onFilter,
  onSetChecked,
  onViewPage,
}: {
  blocks: ExtractedBlock[]
  method: ExtractionMethod
  checks: BlockChecks
  filter: Filter
  onFilter: (filter: Filter) => void
  onSetChecked: SetChecked
  onViewPage: ViewPage
}) {
  const counts = useMemo<Record<Filter, number>>(
    () => ({
      all: blocks.length,
      review: blocks.filter((b) => isOpenToCheck(b, checks)).length,
      checked: blocks.filter((b) => needsChecking(b) && checks[String(b.id)]).length,
      from_pdf_text: blocks.filter((b) => b.verification === 'from_pdf_text').length,
      mismatch: blocks.filter((b) => b.verification === 'mismatch').length,
      ai_read_unverified: blocks.filter((b) => b.verification === 'ai_read_unverified').length,
      image_described: blocks.filter((b) => b.verification === 'image_described').length,
    }),
    [blocks, checks],
  )
  const visible = useMemo(() => {
    const list = blocks.filter((b) => {
      if (filter === 'all') return true
      if (filter === 'review') return isOpenToCheck(b, checks)
      if (filter === 'checked') return needsChecking(b) && Boolean(checks[String(b.id)])
      return b.verification === filter
    })
    // The AI's own score is only used to put the shakiest sections first when checking.
    return filter === 'review' ? [...list].sort((a, b) => a.confidence - b.confidence) : list
  }, [blocks, checks, filter])

  const mainFilters: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'review', label: 'Needs checking' },
    { id: 'checked', label: 'Checked' },
  ]
  const typeFilters: { id: Filter; label: string }[] = [
    { id: 'from_pdf_text', label: verificationLabel('from_pdf_text', method) },
    { id: 'mismatch', label: verificationLabel('mismatch', method) },
    { id: 'ai_read_unverified', label: verificationLabel('ai_read_unverified', method) },
    { id: 'image_described', label: verificationLabel('image_described', method) },
  ].filter((f) => counts[f.id as Filter] > 0) as { id: Filter; label: string }[]
  const typeFilterActive = typeFilters.some((f) => f.id === filter)

  const flaggedTotal = blocks.filter(needsChecking).length
  const checkedTotal = counts.checked
  const openIds = useMemo(() => blocks.filter((b) => isOpenToCheck(b, checks)).map((b) => b.id), [blocks, checks])
  const percent = flaggedTotal === 0 ? 100 : Math.round((checkedTotal / flaggedTotal) * 100)
  const [confirmingAll, setConfirmingAll] = useState(false)

  function goToNext() {
    const scroll = () => {
      const top = 160
      const elements = openIds.map((id) => document.getElementById(`block-${id}`)).filter((el): el is HTMLElement => el !== null)
      const next = elements.find((el) => el.getBoundingClientRect().top > top) ?? elements[0]
      if (!next) return
      next.scrollIntoView({ block: 'center', behavior: 'smooth' })
      next.focus({ preventScroll: true })
    }
    if (filter === 'review' || filter === 'all') scroll()
    else {
      onFilter('review')
      setTimeout(scroll, 50)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {flaggedTotal > 0 ? (
        <div className="sticky top-0 z-10 -mx-1 flex flex-col gap-3 border-b border-border bg-background px-1 pb-3 pt-1">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex min-w-48 flex-1 flex-col gap-1.5">
              <p className="text-sm font-medium" id="check-progress-label">
                {checkedTotal.toLocaleString('en-GB')} of {flaggedTotal.toLocaleString('en-GB')} checked
              </p>
              <div
                role="progressbar"
                aria-labelledby="check-progress-label"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                className="h-2 overflow-hidden rounded-full bg-muted"
              >
                <div className="h-full rounded-full bg-success transition-[width]" style={{ width: `${percent}%` }} />
              </div>
            </div>
            {openIds.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={goToNext}>
                  <ArrowDown aria-hidden="true" />
                  Next to check
                </Button>
                <Button variant="outline" size="sm" onClick={() => setConfirmingAll(true)}>
                  <CheckCheck aria-hidden="true" />
                  Mark all {openIds.length.toLocaleString('en-GB')} as checked
                </Button>
              </div>
            ) : null}
          </div>
          <FilterBar filter={filter} onFilter={onFilter} counts={counts} mainFilters={mainFilters} typeFilters={typeFilters} typeFilterActive={typeFilterActive} />
        </div>
      ) : (
        <FilterBar filter={filter} onFilter={onFilter} counts={counts} mainFilters={mainFilters} typeFilters={typeFilters} typeFilterActive={typeFilterActive} />
      )}

      <AlertDialog open={confirmingAll} onOpenChange={setConfirmingAll}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mark {openIds.length.toLocaleString('en-GB')} sections as checked?</AlertDialogTitle>
            <AlertDialogDescription>
              This records that you have compared every section still waiting to be checked with the original file. Only do this if you have. You can undo any one of them afterwards.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                onSetChecked(openIds, true)
                setConfirmingAll(false)
              }}
            >
              Mark all as checked
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {visible.length === 0 ? (
        <p className="rounded-lg border border-border bg-card px-4 py-6 text-sm text-muted-foreground">
          {filter === 'review' && counts.checked > 0 ? 'Everything that needed checking has been checked.' : 'Nothing matches this filter.'}
        </p>
      ) : (
        <ol className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {visible.map((b) => (
            <BlockRow key={b.id} block={b} method={method} check={checks[String(b.id)]} onSetChecked={onSetChecked} onViewPage={onViewPage} />
          ))}
        </ol>
      )}
    </div>
  )
}

function FilterBar({
  filter,
  onFilter,
  counts,
  mainFilters,
  typeFilters,
  typeFilterActive,
}: {
  filter: Filter
  onFilter: (filter: Filter) => void
  counts: Record<Filter, number>
  mainFilters: { id: Filter; label: string }[]
  typeFilters: { id: Filter; label: string }[]
  typeFilterActive: boolean
}) {
  return (
    <div role="group" aria-label="Filter sections" className="flex flex-wrap items-center gap-2">
      {mainFilters.map((f) => (
        <button
          key={f.id}
          type="button"
          aria-pressed={filter === f.id}
          onClick={() => onFilter(f.id)}
          className={cn(
            'inline-flex min-h-10 items-center gap-1.5 rounded-md border px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
            filter === f.id ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card hover:bg-accent',
          )}
        >
          {f.label}
          <span className="tabular-nums opacity-80">{counts[f.id]}</span>
        </button>
      ))}
      {typeFilters.length > 0 ? (
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <span className="sr-only sm:not-sr-only">Type</span>
          <select
            value={typeFilterActive ? filter : ''}
            onChange={(event) => onFilter((event.target.value || 'all') as Filter)}
            className={cn(
              'min-h-10 rounded-md border bg-card px-3 text-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
              typeFilterActive ? 'border-primary' : 'border-border',
            )}
          >
            <option value="">Any type</option>
            {typeFilters.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label} ({counts[f.id]})
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </div>
  )
}

function VerificationBadge({ verification, method, counted = true }: { verification: Verification; method: ExtractionMethod; counted?: boolean }) {
  const Icon = verification === 'from_pdf_text' ? ShieldCheck : verification === 'mismatch' ? AlertTriangle : ImageIcon
  const amber = verification === 'ai_read_unverified' && counted
  return (
    <span
      className={cn(
        'inline-flex w-fit items-center gap-2 rounded-md border px-2.5 py-1 text-xs font-medium text-pretty',
        verification === 'mismatch' && 'border-destructive/50 bg-destructive/10 text-foreground',
        amber && 'border-warning/40 bg-warning-muted text-warning-foreground',
        !amber && verification !== 'mismatch' && 'border-border bg-card text-foreground',
      )}
    >
      <Icon
        strokeWidth={2.25}
        className={cn(
          'size-5 shrink-0',
          verification === 'from_pdf_text' && 'text-success',
          verification === 'image_described' && 'text-brand',
          verification === 'mismatch' && 'text-destructive',
        )}
        aria-hidden="true"
      />
      {verificationLabel(verification, method)}
    </span>
  )
}

function BlockRow({
  block,
  method,
  check,
  onSetChecked,
  onViewPage,
}: {
  block: ExtractedBlock
  method: ExtractionMethod
  check: BlockCheck | undefined
  onSetChecked: SetChecked
  onViewPage: ViewPage
}) {
  const lines =
    block.lineStart !== null && block.lineEnd !== null ? (block.lineStart === block.lineEnd ? `Line ${block.lineStart}` : `Lines ${block.lineStart} to ${block.lineEnd}`) : null
  const flagged = needsChecking(block)
  const checked = flagged && Boolean(check)
  const what = `${KIND_LABEL[block.kind].toLowerCase()}${block.page !== null ? ` on page ${block.page}` : ''}`
  const showView = onViewPage !== null && block.page !== null

  return (
    <li
      id={`block-${block.id}`}
      tabIndex={-1}
      className={cn(
        'flex scroll-mt-40 flex-col gap-2 px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset md:flex-row md:gap-4',
        !checked && block.verification === 'mismatch' && 'bg-destructive/5',
        !checked && flagged && block.verification === 'ai_read_unverified' && 'bg-warning-muted/60',
      )}
    >
      <div className="flex shrink-0 flex-row flex-wrap items-center gap-2 md:w-60 md:flex-col md:items-start md:gap-1.5">
        <VerificationBadge verification={block.verification} method={method} counted={flagged} />
        <span
          className="text-sm text-muted-foreground"
          title={`${block.source === 'ai_vision' ? 'Read by AI' : block.source === 'pdf_text' ? "The PDF's own text" : "The file's own text"}${lines ? `. ${lines}` : ''}`}
        >
          {block.page !== null ? `Page ${block.page} · ` : ''}
          {KIND_LABEL[block.kind]}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <BlockMarkdown>{block.markdown}</BlockMarkdown>
        {block.mismatchDetail ? <p className="mt-2 text-sm font-medium text-foreground">{block.mismatchDetail}</p> : null}
        {block.note ? <p className="mt-2 text-sm text-muted-foreground">{block.note}</p> : null}
      </div>
      {flagged || showView ? (
        <div className="flex shrink-0 flex-row flex-wrap items-start gap-2 md:w-40 md:flex-col">
          {showView ? (
            <Button variant="outline" size="sm" onClick={() => onViewPage(block.page!)} aria-label={`View page ${block.page} of the original file`}>
              <FileSearch aria-hidden="true" />
              View page {block.page}
            </Button>
          ) : null}
          {flagged && !checked ? (
            <Button variant="outline" size="sm" onClick={() => onSetChecked([block.id], true)} aria-label={`Mark ${what} as checked`}>
              <Check aria-hidden="true" />
              Mark as checked
            </Button>
          ) : null}
          {checked && check ? (
            <div className="flex flex-col items-start gap-1 text-sm text-muted-foreground">
              <p className="flex items-start gap-1.5 text-pretty">
                <Check className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden="true" />
                <span>
                  Checked by {check.name}, <DateText value={check.at} time />
                </span>
              </p>
              <Button variant="ghost" size="xs" onClick={() => onSetChecked([block.id], false)} aria-label={`Undo check on ${what}`}>
                <Undo2 aria-hidden="true" />
                Undo
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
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

function PagesTab({
  report,
  checks,
  onSetChecked,
  onViewPage,
}: {
  report: ExtractionReport
  checks: BlockChecks
  onSetChecked: SetChecked
  onViewPage: ViewPage
}) {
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
            <th scope="col" className="px-4 py-2 font-semibold">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {report.pages.map((p) => {
            const open = report.blocks.filter((b) => b.page === p.page && isOpenToCheck(b, checks))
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
                <td className={cn('px-4 py-2 tabular-nums', open.length > 0 && 'font-medium text-warning-foreground')}>{open.length}</td>
                <td className="px-4 py-2">
                  <div className="flex flex-wrap justify-end gap-2">
                    {onViewPage ? (
                      <Button variant="outline" size="sm" onClick={() => onViewPage(p.page)} aria-label={`View page ${p.page} of the original file`}>
                        <FileSearch aria-hidden="true" />
                        View page
                      </Button>
                    ) : null}
                    {open.length > 0 ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onSetChecked(open.map((b) => b.id), true)}
                        aria-label={`Mark all ${open.length} sections on page ${p.page} as checked`}
                      >
                        <Check aria-hidden="true" />
                        Mark page checked
                      </Button>
                    ) : null}
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
