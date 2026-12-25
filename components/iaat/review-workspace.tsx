'use client'

import { useMemo, useRef, useState } from 'react'
import { AnswerRow } from '@/components/iaat/answer-row'
import { AddProductButton, ExistingProductControls, RemovedProducts, RemoveProductButton } from '@/components/iaat/product-controls'
import { SourcePanel } from '@/components/iaat/source-panel'
import { SummaryCard } from '@/components/iaat/summary-card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { existingId, existingSlotOf, MAX_PRODUCTS, SECTION_TITLE, type SectionId } from '@/lib/iaat/fields'
import { buildSummary } from '@/lib/iaat/summary-sheet'
import { basisOf, buildSheet, productReviewKey, removedExistingSlots, type Evidence, type IaatResult, type Review, type SheetItem } from '@/lib/iaat/types'
import { displayValue } from '@/lib/iaat/values'
import { cn } from '@/lib/utils'

type Filter = 'decide' | 'unchecked' | 'all'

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
  for (const g of groups) for (const i of g.items) if (i.answer?.candidates[0]) return i.answer.candidates[0].evidence[0]
  return null
}

const isUnchecked = (i: SheetItem) => !i.review && i.answer?.status !== 'not_needed'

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
  const counts: Record<Filter, number> = {
    decide: items.filter((i) => i.needsDecision).length + (summaryState.needsDecision ? 1 : 0),
    unchecked: items.filter(isUnchecked).length + (summaryFound && !summaryState.review ? 1 : 0),
    all: items.length + (summaryState.summary ? 1 : 0),
  }
  const [filter, setFilter] = useState<Filter>(counts.decide ? 'decide' : 'all')
  const shows = (i: SheetItem) => (filter === 'decide' ? i.needsDecision : filter === 'unchecked' ? isUnchecked(i) : true)
  const visible = groups.map((g) => ({ ...g, items: g.items.filter(shows) }))

  const fileNames = useMemo(() => new Map(result.documents.map((d) => [d.id, d.name])), [result.documents])
  const [selected, setSelected] = useState<Evidence | null>(() => firstEvidence(visible))
  const [dialogOpen, setDialogOpen] = useState(false)
  const list = useRef<HTMLDivElement>(null)

  function showSource(evidence: Evidence) {
    setSelected(evidence)
    if (!window.matchMedia(WIDE_SCREEN).matches) setDialogOpen(true)
  }

  const adviceDate = items.find((i) => i.key === 'advice_date')?.value ?? null
  const removed = result.products.filter((p) => reviews.some((r) => r.key === productReviewKey(p.id) && r.decision === 'removed'))
  const showSummary =
    filter === 'decide' ? summaryState.needsDecision : filter === 'unchecked' ? summaryFound && !summaryState.review : true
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

  const filters: { id: Filter; label: string }[] = [
    { id: 'decide', label: 'Needs your decision' },
    { id: 'unchecked', label: 'Not checked' },
    { id: 'all', label: 'All answers' },
  ]

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Which answers to show" className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={cn(
              'inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5 text-sm font-medium hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
              filter === f.id && 'border-brand bg-brand text-brand-foreground hover:bg-brand',
            )}
          >
            {f.label}
            <span className="tabular-nums">{counts[f.id]}</span>
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div ref={list} tabIndex={-1} aria-label="Answers" role="region" className="flex min-w-0 flex-col gap-6 outline-none">
          {!hasRows ? (
            <p className="rounded-lg border border-border bg-card px-4 py-6 text-sm">
              {filter === 'decide' ? 'Nothing is waiting for your decision. Every answer should still be checked before the sheet is used.' : 'Every answer has been checked.'}
            </p>
          ) : null}
          {visible.map((g) =>
            g.items.length || (g.productId && filter === 'all') ? (
              <section key={g.id} aria-labelledby={`group-${g.id}`} className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-3">
                  <h3 id={`group-${g.id}`} className="font-serif text-lg font-semibold text-brand text-balance">
                    {g.title}
                  </h3>
                  {g.productId ? <RemoveProductButton caseId={caseId} productId={g.productId} name={g.title} /> : null}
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
                      fileNames={fileNames}
                      onShowSource={showSource}
                      onDecided={() => list.current?.focus({ preventScroll: true })}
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
