import { buildSheet, productReviewKey, type Evidence, type IaatResult, type Review, type SheetItem, type Summary, type SummaryPoint } from '@/lib/iaat/types'

export const isCountable = (item: SheetItem) => item.answer?.status !== 'not_needed'
export const isToDecide = (item: SheetItem) => isCountable(item) && item.needsDecision
export const isReady = (item: SheetItem) => isCountable(item) && !item.review && !item.needsDecision

export type AssessmentReviewCounts = { ready: number; toDecide: number }

export function assessmentReviewCounts(result: IaatResult, reviews: Review[]): AssessmentReviewCounts {
  const { caseItems, products } = buildSheet(result, reviews)
  const items = [...caseItems, ...products.flatMap((product) => product.items)]
  const summary = buildSummary(result, reviews)
  return {
    ready: items.filter(isReady).length + (summary.summary?.status === 'found' && !summary.review && !summary.needsDecision ? 1 : 0),
    toDecide: items.filter(isToDecide).length + (summary.needsDecision ? 1 : 0),
  }
}

/** The key the auditor's decision about the summary is saved under. */
export const SUMMARY_KEY = 'summary'

export type SummaryLine = { kind: 'heading' | 'point'; text: string; evidence: Evidence[] }

const OVERVIEW_HEADING = 'Overview'
const OTHER_HEADING = 'Other points'
const POINT_PREFIX = '- '

function group(heading: string, points: SummaryPoint[]): SummaryLine[] {
  if (!points.length) return []
  return [{ kind: 'heading', text: heading, evidence: [] }, ...points.map((p) => ({ kind: 'point' as const, text: p.text, evidence: p.evidence }))]
}

/** The summary as headings and sentences. Products the auditor took out of the sheet are left out. */
export function summaryLines(summary: Summary, hiddenProductIds: ReadonlySet<string> = new Set()): SummaryLine[] {
  return [
    ...group(OVERVIEW_HEADING, summary.overview),
    ...summary.products.filter((g) => !g.productId || !hiddenProductIds.has(g.productId)).flatMap((g) => group(g.heading, g.points)),
    ...group(OTHER_HEADING, summary.other),
  ]
}

/** The summary as plain text, which is also what the auditor edits. Sentences start with "- ", anything else is a heading. */
export function linesToText(lines: SummaryLine[]): string {
  return lines
    .map((l, i) => (l.kind === 'heading' ? `${i === 0 ? '' : '\n'}${l.text}` : `${POINT_PREFIX}${l.text}`))
    .join('\n')
}

export const summaryPlainText = (summary: Summary) => linesToText(summaryLines(summary))

export function textToLines(text: string): SummaryLine[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) =>
      l.startsWith('-') ? { kind: 'point' as const, text: l.replace(/^-\s*/, ''), evidence: [] } : { kind: 'heading' as const, text: l, evidence: [] },
    )
    .filter((l) => l.text)
}

/** "Suitability Report, p4" for the first pages the sentence draws on. */
export function summarySource(evidence: Evidence[]): string {
  return [...new Set(evidence.map((e) => (e.page === null ? e.source : `${e.source}, p${e.page}`)))].slice(0, 2).join('; ')
}

export type SheetSummary = {
  summary: Summary | null
  review: Review | null
  /** The summary as the AI wrote it, for the whole report. */
  found: string | null
  /** What goes into the sheet. */
  lines: SummaryLine[]
  needsDecision: boolean
  outdated: boolean
}

/** Combines the summary the AI wrote with what the auditor decided. The screen and the Excel file both use this. */
export function buildSummary(result: IaatResult, reviewList: Review[]): SheetSummary {
  const summary = result.summary ?? null
  const review = reviewList.find((r) => r.key === SUMMARY_KEY) ?? null
  const found = summary?.status === 'found' ? summaryPlainText(summary) : null
  const outdated = Boolean(review && found !== review.foundValue)
  const hidden = new Set(
    result.products.filter((p) => reviewList.some((r) => r.key === productReviewKey(p.id) && r.decision === 'removed')).map((p) => p.id),
  )
  let lines: SummaryLine[] = []
  if (review?.decision === 'changed') lines = review.value ? textToLines(review.value) : []
  else if (summary?.status === 'found') lines = summaryLines(summary, hidden)
  return { summary, review, found, lines, needsDecision: found !== null && (!review || outdated), outdated }
}
