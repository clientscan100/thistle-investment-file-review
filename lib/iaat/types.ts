import type { DocumentType } from '@/lib/iaat/document-types'
import { CASE_FIELDS, EXISTING_COUNT_ID, existingSlotOf, PRODUCT_FIELDS, productKey, type FieldDef, type Period, type SectionId } from '@/lib/iaat/fields'

export type AnswerStatus = 'found' | 'worked_out' | 'conflict' | 'not_found' | 'unreadable' | 'not_needed'

export const STATUS_LABEL: Record<AnswerStatus, string> = {
  found: 'Found',
  worked_out: 'Worked out',
  conflict: 'Conflict',
  not_found: 'Not found',
  unreadable: 'Unreadable',
  not_needed: 'Not needed',
}

export type Evidence = {
  documentId: string
  /** "Fact Find", "Illustration 1". */
  source: string
  page: number | null
  /** Word files have no fixed pages, so theirs come from the breaks Word last saved. */
  approximate: boolean
  heading: string | null
  quote: string
}

export type Candidate = {
  value: string
  evidence: Evidence[]
  note: string | null
  /** The date this value applies to (YYYY-MM-DD), when the document gives one. */
  asAt?: string | null
}

export type Answer = {
  status: AnswerStatus
  value: string | null
  reason: string | null
  /** Preferred value first, then every other value found. */
  candidates: Candidate[]
  warnings: string[]
  /** Other values the documents give for other dates. Not a conflict, so they go in the comments instead. */
  otherDates?: string[]
}

export type UsedDocument = { id: string; name: string; type: DocumentType; label: string; readAt: string | null }

export type Product = { id: string; name: string }

/** One sentence of the recommendation summary, with the words in the Suitability Report that back it. */
export type SummaryPoint = { text: string; evidence: Evidence[] }

/** The points about one product. productId is null when the summary names a product that is not in the product list. */
export type SummaryGroup = { productId: string | null; heading: string; points: SummaryPoint[] }

export type Summary = {
  status: 'found' | 'not_found'
  /** Why there is no summary, when there is none. */
  reason: string | null
  overview: SummaryPoint[]
  products: SummaryGroup[]
  other: SummaryPoint[]
  warnings: string[]
}

export type IaatResult = {
  version: 1
  documents: UsedDocument[]
  products: Product[]
  /** Products beyond the five the sheet has room for. */
  extraProducts: string[]
  answers: Record<string, Answer>
  /** The Recommendation Summary tab. A result filled in before this tab was added does not have it. */
  summary?: Summary
}

/** Groups of questions answered so far. Total is 0 until the products are known. */
export type SheetProgress = { done: number; total: number }

export type Decision = 'accepted' | 'changed' | 'added' | 'removed'

export type Review = {
  key: string
  decision: Decision
  value: string | null
  foundValue: string | null
  reviewer: string | null
  reviewedAt: string
}

export type SheetItem = {
  key: string
  field: FieldDef
  answer: Answer | null
  review: Review | null
  /** What goes into the sheet: the auditor's decision if there is one, otherwise what was found. */
  value: string | null
  needsDecision: boolean
}

export type SheetProduct = Product & { items: SheetItem[] }

const PRODUCT_REVIEW_PREFIX = 'product@'
export const productReviewKey = (id: string) => `${PRODUCT_REVIEW_PREFIX}${id}`

const EXISTING_REVIEW_PREFIX = 'existing@'
export const existingReviewKey = (slot: number) => `${EXISTING_REVIEW_PREFIX}${slot}`

/** Existing products the auditor took out, by slot number. */
export function removedExistingSlots(reviewList: Review[]): number[] {
  return reviewList.filter((r) => r.decision === 'removed' && r.key.startsWith(EXISTING_REVIEW_PREFIX)).map((r) => Number(r.key.slice(EXISTING_REVIEW_PREFIX.length)))
}

export function needsDecision(field: FieldDef, answer: Answer | null): boolean {
  if (!answer) return field.importance === 'essential'
  if (answer.warnings.length) return true
  if (answer.status === 'not_found') return field.importance === 'essential'
  return answer.status === 'conflict' || answer.status === 'worked_out' || answer.status === 'unreadable'
}

/** The found value has changed since the auditor decided, so their decision needs another look. */
export function reviewIsOutdated(review: Review | null, answer: Answer | null) {
  return Boolean(review && (answer?.value ?? null) !== review.foundValue)
}

function toItem(key: string, field: FieldDef, answers: Record<string, Answer>, reviews: Map<string, Review>): SheetItem {
  const answer = answers[key] ?? null
  const review = reviews.get(key) ?? null
  return {
    key,
    field,
    answer,
    review,
    value: review ? review.value : (answer?.value ?? null),
    needsDecision: review ? reviewIsOutdated(review, answer) : needsDecision(field, answer),
  }
}

export type Basis = 'Monthly' | 'Annually'

export function basisOf(caseItems: SheetItem[], period: Period): Basis | null {
  const value = caseItems.find((i) => i.key === (period === 'current' ? 'exp_cur_basis' : 'exp_ret_basis'))?.value
  return value === 'Monthly' || value === 'Annually' ? value : null
}

export const perText = (basis: Basis | null) => (basis === 'Monthly' ? ' a month' : basis === 'Annually' ? ' a year' : '')

/** Sections this result has answers for. One filled in before a section was added does not have it. */
export function filledSections(result: IaatResult): SectionId[] {
  return [...new Set(CASE_FIELDS.filter((f) => f.id in result.answers).map((f) => f.section))]
}

export const isFromOlderVersion = (result: IaatResult) =>
  filledSections(result).length < new Set(CASE_FIELDS.map((f) => f.section)).size || result.summary === undefined

/** Combines what was found with what the auditor decided. The screen and the Excel file both use this. */
export function buildSheet(result: IaatResult, reviewList: Review[]): { caseItems: SheetItem[]; products: SheetProduct[] } {
  const reviews = new Map(reviewList.map((r) => [r.key, r]))
  const added = reviewList
    .filter((r) => r.decision === 'added')
    .map((r) => ({ id: r.key.slice(PRODUCT_REVIEW_PREFIX.length), name: r.value ?? 'Added product' }))
  const sections = filledSections(result)
  const kept = result.products.filter((p) => reviews.get(productReviewKey(p.id))?.decision !== 'removed')
  const removed = new Set(removedExistingSlots(reviewList))
  const items = CASE_FIELDS.filter((f) => sections.includes(f.section)).map((f) => {
    const item = toItem(f.id, f, result.answers, reviews)
    const slot = existingSlotOf(f.id)
    return slot && removed.has(slot) ? { ...item, value: null, needsDecision: false } : item
  })
  const filledSlots = new Set(items.filter((i) => i.value !== null).map((i) => existingSlotOf(i.key)).filter(Boolean))
  const caseItems = items.map((item) => {
    if (item.key !== EXISTING_COUNT_ID || item.review) return item
    // Taking a product out changes the count, which is then the auditor's own doing.
    return { ...item, value: filledSlots.size ? String(filledSlots.size) : null, needsDecision: removed.size ? false : item.needsDecision }
  })
  return {
    caseItems,
    products: [...kept, ...added].map((p) => ({
      ...p,
      items: PRODUCT_FIELDS.map((f) => toItem(productKey(f.id, p.id), f, result.answers, reviews)),
    })),
  }
}

export function formatSource(e: Evidence): string {
  const page = e.page === null ? '' : `, page ${e.page}${e.approximate ? ' (approx.)' : ''}`
  return `${e.source}${page}`
}
