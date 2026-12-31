'use client'

import { useMemo, useRef, useState, useTransition } from 'react'
import { CheckCheck } from 'lucide-react'
import { toast } from 'sonner'
import { acceptFoundAnswers } from '@/app/actions/iaat'
import { AnswerRow } from '@/components/iaat/answer-row'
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
import { AddProductButton, ExistingProductControls, RemovedProducts, RemoveProductButton } from '@/components/iaat/product-controls'
import { SourcePanel } from '@/components/iaat/source-panel'
import { SummaryCard } from '@/components/iaat/summary-card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Hint } from '@/components/iaat/hint'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { existingId, existingSlotOf, MAX_PRODUCTS, SECTION_TITLE, type SectionId } from '@/lib/iaat/fields'
import { buildSummary, isCountable, isReady, isToDecide } from '@/lib/iaat/summary-sheet'
import { basisOf, buildSheet, productReviewKey, removedExistingSlots, type Evidence, type IaatResult, type Review, type SheetItem } from '@/lib/iaat/types'
import { displayValue } from '@/lib/iaat/values'
import { cn } from '@/lib/utils'

/** decide + ready + checked always add up to all. Not needed is counted separately. */
type Filter = 'decide' | 'ready' | 'checked' | 'all' | 'notneeded'

const FILTER_LABEL: Record<Filter, string> = {
  decide: 'Needs your decision',
  ready: 'Ready to check',
  checked: 'Checked',
  all: 'All answers',
  notneeded: 'Not needed',
}

const FILTER_HINT: Record<Filter, string> = {
  decide: 'Conflicts, missing answers and anything with a warning. Each one needs you to choose or confirm.',
  ready: 'Found in the documents with no warnings. Look at the source, then accept or change.',
  checked: 'Answers you have accepted or changed.',
  all: 'Every answer that applies to this case: needs your decision, ready to check and checked added together.',
  notneeded: 'Left blank on purpose, for example because the advice is for one person or there is no mortgage.',
}

const WIDE_SCREEN = '(min-width: 1024px)'
const CASE_SECTIONS: SectionId[] = [
  'firm',
  'advice',
  'client',
  'partner',
  'objectives',
  'risk',
  'knowledge',
  'expenditure',
  'retirement',
  'finances',
  'partner_finances',
  'existing',
]

type Group = { id: string; title: string; productId?: string; items: SheetItem[] }

function firstEvidence(groups: Group[]): Evidence | null {
  for (const g of groups) {
    for (const i of g.items) {
      const evidence = i.answer?.candidates[0]?.evidence[0]
      if (evidence) return evidence
    }
  }
  return null
}

/** The page an answer was read from: the one in use, else the best match. Null when nothing was found. */
function sourceOf(item: SheetItem): Evidence | null {
  const candidates = item.answer?.candidates ?? []
  const current = candidates.find((c) => c.value === item.value) ?? candidates[0]
  return current?.evidence[0] ?? null
}

const isUnchecked = (i: SheetItem) => !i.review && i.answer?.status !== 'not_needed'
const isChecked = (i: SheetItem) => isCountable(i) && Boolean(i.review) && !i.needsDecision
/** Found cleanly: one answer, no warnings, not yet decided. Mirrors the server's check. */
const isCleanlyFound = (i: SheetItem) =>
  !i.review &&
  i.answer?.value != null &&
  (i.answer.status === 'found' || i.answer.status === 'worked_out') &&
  i.answer.warnings.length === 0 &&
  i.answer.candidates.length <= 1

export function ReviewWorkspace({ caseId, caseHref, result, reviews }: { caseId: string; caseHref: string; result: IaatResult; reviews: Review[] }) {
  const { groups, products, basis } = useMemo(() => {
    const sheet = buildSheet(result, reviews)
    const all: Group[] = [
      ...CASE_SECTIONS.map((s) => ({ id: s, title: SECTION_TITLE[s], items: sheet.caseItems.filter((i) => i.field.section === s) })),
      ...sheet.products.map((p, i) => ({ id: p.id, title: `Product ${i + 1}: ${p.name}`, productId: p.id, items: p.items })),
    ]
    const basis = { current: basisOf(sheet.caseItems, 'current'), retirement: basisOf(sheet.caseItems, 'retirement') }
    return { groups: all, products: sheet.products, basis }
  }, [result, reviews])

  const summaryState = useMemo(() => buildSummary(result, reviews), [result, reviews])
  const summaryFound = summaryState.summary?.status === 'found'
  const items = groups.flatMap((g) => g.items)
  const summaryReady = summaryFound && !summaryState.review && !summaryState.needsDecision
  const summaryChecked = summaryFound && Boolean(summaryState.review) && !summaryState.needsDecision
  const toDecide = items.filter(isToDecide).length + (summaryState.needsDecision ? 1 : 0)
  const toCheck = items.filter(isReady).length + (summaryReady ? 1 : 0)
  const done = items.filter(isChecked).length + (summaryChecked ? 1 : 0)
  const counts: Record<Filter, number> = {
    decide: toDecide,
    ready: toCheck,
    checked: done,
    all: toDecide + toCheck + done,
    notneeded: items.filter((i) => !isCountable(i)).length,
  }
  const [filter, setFilter] = useState<Filter>(counts.decide ? 'decide' : counts.ready ? 'ready' : 'all')
  const shows = (i: SheetItem) =>
    filter === 'decide'
      ? isToDecide(i)
      : filter === 'ready'
        ? isReady(i)
        : filter === 'checked'
          ? isChecked(i)
          : filter === 'notneeded'
            ? !isCountable(i)
            : isCountable(i)
  const visible = groups.map((g) => ({ ...g, items: g.items.filter(shows) }))

  const fileNames = useMemo(() => new Map(result.documents.map((d) => [d.id, d.name])), [result.documents])
  const [selected, setSelected] = useState<Evidence | null>(() => firstEvidence(visible))
  const [selectedAnswerKey, setSelectedAnswerKey] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const list = useRef<HTMLDivElement>(null)

  function showSource(evidence: Evidence) {
    setSelected(evidence)
    if (!window.matchMedia(WIDE_SCREEN).matches) setDialogOpen(true)
  }

  function selectAnswer(item: SheetItem, openSourceOnMobile = true) {
    setSelectedAnswerKey(item.key)
    const evidence = sourceOf(item)
    setSelected(evidence)
    if (evidence && openSourceOnMobile && !window.matchMedia(WIDE_SCREEN).matches) setDialogOpen(true)
  }

  const [bulk, setBulk] = useState<{ title: string; keys: string[] } | null>(null)
  const [bulkPending, startBulk] = useTransition()

  function focusAnswer(key: string | null) {
    const el = key ? document.getElementById(`answer-${key}`) : null
    if (!el) return void list.current?.focus({ preventScroll: true })
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    el.focus({ preventScroll: true })
  }

  /** After a decision, move to the next answer that still needs looking at. */
  function advance(key: string, undone: boolean) {
    if (undone) return void list.current?.focus({ preventScroll: true })
    const flat = visible.flatMap((g) => g.items)
    const index = flat.findIndex((i) => i.key === key)
    const next = flat.slice(index + 1).find((i) => isUnchecked(i))
    setSelectedAnswerKey(next?.key ?? null)
    if (next) setSelected(sourceOf(next))
    setTimeout(() => focusAnswer(next?.key ?? null), 250)
  }

  function confirmBulk() {
    if (!bulk) return
    const keys = bulk.keys
    startBulk(async () => {
      const result = await acceptFoundAnswers(caseId, keys)
      setBulk(null)
      if (!result.ok) return void toast.error(result.error)
      toast.success(`${result.accepted ?? keys.length} answers accepted.`)
    })
  }

  function jumpTo(id: string) {
    document.getElementById(`group-${id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }

  function jumpToAnswer(key: string) {
    const item = visible.flatMap((group) => group.items).find((answer) => answer.key === key)
    if (!item) return
    selectAnswer(item, false)
    focusAnswer(key)
  }

  const checkedTotal = counts.checked
  const checkableTotal = counts.all
  const percent = checkableTotal === 0 ? 100 : Math.round((checkedTotal / checkableTotal) * 100)
  const sectionStats = (g: Group) => {
    const countable = g.items.filter(isCountable)
    return { done: countable.filter(isChecked).length, total: countable.length }
  }

  const adviceDate = items.find((i) => i.key === 'advice_date')?.value ?? null
  const removed = result.products.filter((p) => reviews.some((r) => r.key === productReviewKey(p.id) && r.decision === 'removed'))
  const showSummary =
    filter === 'decide'
      ? summaryState.needsDecision
      : filter === 'ready'
        ? summaryReady
        : filter === 'checked'
          ? summaryChecked
          : filter === 'notneeded'
            ? false
            : true
  const hasRows = visible.some((g) => g.items.length) || showSummary
  const removedSlots = removedExistingSlots(reviews)
  const existingSlots = useMemo(() => {
    const names = new Map<number, string>()
    for (const i of groups.flatMap((g) => g.items)) {
      const slot = existingSlotOf(i.field.id)
      if (slot && i.value !== null && !names.has(slot)) names.set(slot, '')
      if (slot && i.value !== null && i.field.id === existingId(slot, 'provider')) names.set(slot, displayValue(i.field, i.value))
    }
    return Array.from(names, ([slot, name]) => ({ slot, name: name || 'product' })).sort((a, b) => a.slot - b.slot)
  }, [groups])

  const splitFilters: Filter[] = ['decide', 'ready', 'checked']
  const totalFilters: Filter[] = counts.notneeded ? ['all', 'notneeded'] : ['all']

  // A plain function, not a component, so the buttons keep keyboard focus when the filter changes.
  function filterTab(id: Filter) {
    return (
      <Tooltip key={id}>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
            className={cn(
              'inline-flex min-h-10 items-center gap-2 rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
              filter === id && 'border-brand bg-brand text-brand-foreground hover:bg-brand',
            )}
          >
            {FILTER_LABEL[id]}
            <span className="tabular-nums">{counts[id]}</span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="max-w-64">
          {FILTER_HINT[id]}
        </TooltipContent>
      </Tooltip>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-0 z-10 -mx-1 flex flex-col gap-3 border-b border-border bg-background px-1 pb-3 pt-1">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="flex min-w-48 flex-1 flex-col gap-1.5">
            <p id="review-progress-label" className="text-sm font-medium">
              {checkedTotal} of {checkableTotal} answers checked
            </p>
            <div
              role="progressbar"
              aria-labelledby="review-progress-label"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              className="h-2 overflow-hidden rounded-full bg-muted"
            >
              <div className="h-full rounded-full bg-success transition-[width]" style={{ width: `${percent}%` }} />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            Go to
            <select
              value=""
              onChange={(e) => {
                if (e.target.value) jumpTo(e.target.value)
                e.target.value = ''
              }}
              className="min-h-10 rounded-md border border-border bg-card px-3 text-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <option value="">Choose a section</option>
              {visible
                .filter((g) => g.items.length)
                .map((g) => {
                  const s = sectionStats(groups.find((x) => x.id === g.id) ?? g)
                  return (
                    <option key={g.id} value={g.id}>
                      {g.title} ({s.done}/{s.total})
                    </option>
                  )
                })}
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            Go to answer
            <select
              defaultValue=""
              onChange={(e) => {
                const key = e.target.value
                if (key) jumpToAnswer(key)
                e.target.value = ''
              }}
              className="min-h-10 max-w-full rounded-md border border-border bg-card px-3 text-sm font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <option value="">Choose an answer</option>
              {visible
                .filter((group) => group.items.length)
                .map((group) => (
                  <optgroup key={group.id} label={group.title}>
                    {group.items.map((item) => (
                      <option key={item.key} value={item.key}>
                        {item.field.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
            </select>
          </label>
        </div>
        <TooltipProvider delayDuration={200}>
          <div role="group" aria-label="Which answers to show" className="flex flex-wrap items-center gap-2">
            {splitFilters.map(filterTab)}
            <span aria-hidden="true" className="mx-1 hidden h-6 w-px bg-border sm:block" />
            {totalFilters.map(filterTab)}
          </div>
        </TooltipProvider>
        <div className="flex flex-col gap-0.5 text-sm text-muted-foreground">
          <p>
            {counts.decide} need your decision + {counts.ready} ready to check + {counts.checked} checked = {counts.all} answers.
            {counts.notneeded ? ` ${counts.notneeded} more are not needed for this case.` : ''}
          </p>
          <p>{FILTER_HINT[filter]}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div ref={list} tabIndex={-1} aria-label="Answers" role="region" className="flex min-w-0 flex-col gap-6 outline-none">
          {!hasRows ? (
            <p className="rounded-lg border border-border bg-card px-4 py-6 text-sm">
              {filter === 'decide'
                ? 'Nothing is waiting for your decision. Every answer should still be checked before the sheet is used.'
                : filter === 'ready'
                  ? 'Nothing is left to check.'
                  : filter === 'checked'
                    ? 'You have not checked any answers yet.'
                    : filter === 'notneeded'
                      ? 'Every answer applies to this case.'
                      : 'There are no answers to show.'}
            </p>
          ) : null}
          {visible.map((g) =>
            g.items.length || (g.productId && filter === 'all') ? (
              <section key={g.id} aria-labelledby={`group-${g.id}`} className="flex scroll-mt-40 flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                  <div className="flex flex-wrap items-baseline gap-x-3">
                    <h3 id={`group-${g.id}`} className="font-serif text-lg font-semibold text-brand text-balance">
                      {g.title}
                    </h3>
                    <span className="text-sm tabular-nums text-muted-foreground">
                      {sectionStats(groups.find((x) => x.id === g.id) ?? g).done} of {sectionStats(groups.find((x) => x.id === g.id) ?? g).total} checked
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {(() => {
                      const keys = (groups.find((x) => x.id === g.id) ?? g).items.filter(isCleanlyFound).map((i) => i.key)
                      return keys.length > 0 ? (
                        <Hint
                          label={`Accept the ${keys.length} ${keys.length === 1 ? 'answer' : 'answers'} here that were found in one place with no warnings. You will be asked to confirm first.`}
                        >
                          <Button variant="outline" size="sm" onClick={() => setBulk({ title: g.title, keys })}>
                            <CheckCheck aria-hidden="true" />
                            Accept {keys.length} found<span className="sr-only"> in {g.title}</span>
                          </Button>
                        </Hint>
                      ) : null
                    })()}
                    {g.productId ? <RemoveProductButton caseId={caseId} productId={g.productId} name={g.title} /> : null}
                  </div>
                </div>
                <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
                  {g.items.map((item) => (
                    <AnswerRow
                      key={item.key}
                      caseId={caseId}
                      item={item}
                      adviceDate={adviceDate}
                      basis={item.field.period ? basis[item.field.period] : null}
                      selected={selected}
                      selectedAnswer={selectedAnswerKey === item.key}
                      fileNames={fileNames}
                      onSelectAnswer={() => selectAnswer(item)}
                      onShowSource={(evidence) => {
                        setSelectedAnswerKey(item.key)
                        showSource(evidence)
                      }}
                      onDecided={advance}
                    />
                  ))}
                </ul>
                {g.id === 'existing' ? <ExistingProductControls caseId={caseId} slots={existingSlots} removedSlots={removedSlots} /> : null}
              </section>
            ) : null,
          )}
          {showSummary ? (
            <SummaryCard
              caseId={caseId}
              state={summaryState}
              selected={selected}
              fileNames={fileNames}
              onShowSource={showSource}
              onDecided={() => list.current?.focus({ preventScroll: true })}
            />
          ) : null}
          <section aria-label="Recommended products" className="flex flex-col items-start gap-3">
            {products.length === 0 ? <p className="text-sm text-muted-foreground">No recommended product was found in these documents.</p> : null}
            {result.extraProducts.length ? (
              <p className="text-sm text-warning-foreground">
                The sheet has room for {MAX_PRODUCTS} products. Not included: {result.extraProducts.join(', ')}.
              </p>
            ) : null}
            <RemovedProducts caseId={caseId} products={removed} />
            {products.length < MAX_PRODUCTS ? <AddProductButton caseId={caseId} /> : null}
          </section>
        </div>

        <aside aria-label="Source" className="hidden lg:block">
          <div className="sticky top-4 h-[calc(100dvh-2rem)] overflow-hidden rounded-lg border border-border bg-card">
            {selected ? (
              <SourcePanel evidence={selected} fileName={fileNames.get(selected.documentId)} caseHref={caseHref} />
            ) : (
              <p className="p-5 text-sm text-muted-foreground">Choose a source next to an answer to see the page it came from.</p>
            )}
          </div>
        </aside>
      </div>

      <AlertDialog open={bulk !== null} onOpenChange={(open) => (open ? null : setBulk(null))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Accept {bulk?.keys.length} found answers?</AlertDialogTitle>
            <AlertDialogDescription>
              {`In "${bulk?.title}", this accepts every answer that was found in one place with no warnings, as written. Conflicts, gaps and anything with a warning are left for you. Each one can be undone.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={bulkPending}
              onClick={(e) => {
                e.preventDefault()
                confirmBulk()
              }}
            >
              Accept found answers
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="flex h-[90dvh] flex-col gap-0 overflow-hidden p-0 pt-8 lg:hidden">
          <DialogHeader className="sr-only">
            <DialogTitle>Source</DialogTitle>
            <DialogDescription>The page this answer came from.</DialogDescription>
          </DialogHeader>
          {selected && dialogOpen ? <SourcePanel evidence={selected} fileName={fileNames.get(selected.documentId)} caseHref={caseHref} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
