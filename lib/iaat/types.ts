import type { DocumentType } from '@/lib/iaat/document-types'
import { CASE_FIELDS, PRODUCT_FIELDS, productKey, type FieldDef, type Period, type SectionId } from '@/lib/iaat/fields'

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

export type Candidate = { value: string; evidence: Evidence[]; note: string | null }

export type Answer = {
  status: AnswerStatus
  value: string | null
  reason: string | null
  /** Preferred value first, then every other value found. */
  candidates: Candidate[]
  warnings: string[]
}

export type UsedDocument = { id: string; name: string; type: DocumentType; label: string; readAt: string | null }

export type Product = { id: string; name: string }

export type IaatResult = {
  version: 1
  documents: UsedDocument[]
  products: Product[]
  /** Products beyond the five the sheet has room for. */
  extraProducts: string[]
  answers: Record<string, Answer>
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

export const isFromOlderVersion = (result: IaatResult) => filledSections(result).length < new Set(CASE_FIELDS.map((f) => f.section)).size

/** Combines what was found with what the auditor decided. The screen and the Excel file both use this. */
export function buildSheet(result: IaatResult, reviewList: Review[]): { caseItems: SheetItem[]; products: SheetProduct[] } {
  const reviews = new Map(reviewList.map((r) => [r.key, r]))
  const added = reviewList
    .filter((r) => r.decision === 'added')
    .map((r) => ({ id: r.key.slice(PRODUCT_REVIEW_PREFIX.length), name: r.value ?? 'Added product' }))
  const sections = filledSections(result)
  const kept = result.products.filter((p) => reviews.get(productReviewKey(p.id))?.decision !== 'removed')
  return {
    caseItems: CASE_FIELDS.filter((f) => sections.includes(f.section)).map((f) => toItem(f.id, f, result.answers, reviews)),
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
