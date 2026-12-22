/**
 * The extraction report stored against every document.
 *
 * Safe to import from client and server code: types and pure helpers only.
 */

import { hasEnoughToCompare } from '@/lib/documents/verify'

export type BlockKind =
  | 'heading'
  | 'paragraph'
  | 'table'
  | 'list'
  | 'figure'
  | 'form_field'
  | 'signature'
  | 'header_footer'
  | 'other'

/** `file_text` is read straight from the file's own text; `ai` is read by the model from an image or page. */
export type BlockOrigin = 'file_text' | 'ai'

export type ExtractedBlock = {
  id: number
  /** PDF or image page, or null for Word and text files. */
  page: number | null
  kind: BlockKind
  markdown: string
  /** 0 to 1. */
  confidence: number
  origin: BlockOrigin
  /** True when the words and numbers were cross-checked against the file's own text layer. */
  verified: boolean
  note?: string
}

export type GapKind =
  | 'illegible'
  | 'chart_values'
  | 'image_unreadable'
  | 'masked'
  | 'omitted'
  | 'not_processed'
  | 'unsupported'
  | 'other'

export type ExtractionGap = {
  id: number
  page: number | null
  kind: GapKind
  /** Where in the document, in plain words. */
  location: string
  /** What could not be extracted and why. */
  description: string
}

export type PageSummary = {
  page: number
  confidence: number
  blocks: number
  /** True when the page was cross-checked against the PDF's own text layer. */
  checked: boolean
  /** Share of the PDF's own text found in the extraction, 0 to 1. Null when not checked. */
  coverage: number | null
}

export type ExtractionMethod = 'docx' | 'pdf' | 'image' | 'text'

export type ExtractionStats = {
  overallConfidence: number
  blocks: number
  /** Blocks below the review threshold. */
  reviewBlocks: number
  gaps: number
  characters: number
  /** Share of characters read directly from the file rather than by the model, 0 to 1. */
  exactShare: number
  pagesTotal: number | null
  pagesRead: number
  pagesChecked: number
}

export type ExtractionReport = {
  version: 1
  method: ExtractionMethod
  blocks: ExtractedBlock[]
  gaps: ExtractionGap[]
  pages: PageSummary[]
  stats: ExtractionStats
}

/** A block or gap before ids are assigned. */
export type BlockDraft = Omit<ExtractedBlock, 'id'>
export type GapDraft = Omit<ExtractionGap, 'id'>

/** What each extractor hands back; the orchestrator turns it into an ExtractionReport. */
export type ExtractionDraft = {
  method: ExtractionMethod
  blocks: BlockDraft[]
  gaps: GapDraft[]
  pages: PageSummary[]
  pagesTotal: number | null
}

/** Blocks below this are flagged for a human to check. */
export const REVIEW_THRESHOLD = 0.8

export type ConfidenceBand = 'high' | 'good' | 'review'

export function confidenceBand(value: number): ConfidenceBand {
  if (value >= 0.95) return 'high'
  if (value >= REVIEW_THRESHOLD) return 'good'
  return 'review'
}

export const BAND_LABEL: Record<ConfidenceBand, string> = {
  high: 'High',
  good: 'Good',
  review: 'Check',
}

export function formatConfidence(value: number) {
  const pct = Math.round(value * 100)
  // Never round a figure that is not perfect up to 100.
  return `${value < 1 && pct >= 100 ? 99 : pct}%`
}

export const GAP_LABEL: Record<GapKind, string> = {
  illegible: 'Illegible text',
  chart_values: 'Chart values',
  image_unreadable: 'Image not readable',
  masked: 'Masked or redacted',
  omitted: 'Possibly missed',
  not_processed: 'Not processed',
  unsupported: 'Unsupported content',
  other: 'Other',
}

export const GAP_ADVICE: Record<GapKind, string> = {
  illegible: 'Check this against the original file, or ask the client for a clearer copy.',
  chart_values: 'The figures behind a chart are usually not printed. Ask for the source data or a table of values.',
  image_unreadable: 'Re-save the image in a common format (PNG or JPEG) at a higher resolution and upload it again.',
  masked: 'The original file already hides this text. Request an unmasked copy if you need the value.',
  omitted: 'The file contains text that did not appear in the extraction. Read the document again, or check the original.',
  not_processed: 'Use Read again to retry these pages, or split the file into smaller parts.',
  unsupported: 'This kind of content cannot be read yet. Export it as a PDF or a table and upload that too.',
  other: 'Check this against the original file.',
}

export type CheckStatus = 'matched' | 'mismatched' | 'not_compared'

/**
 * Outcome of comparing a block with the file's own text. Derived rather than
 * stored, so it must follow the same skip rules as `verifyPage` in extract-pdf.
 */
export function checkStatus(block: ExtractedBlock, pages: PageSummary[]): CheckStatus {
  if (block.verified) return 'matched'
  const pageChecked = pages.some((p) => p.page === block.page && p.checked)
  if (!pageChecked || block.kind === 'figure' || !hasEnoughToCompare(block.markdown)) return 'not_compared'
  return 'mismatched'
}

type Weighted = Pick<ExtractedBlock, 'confidence' | 'markdown' | 'origin'>

const MIN_WEIGHT = 20

export function computeStats(
  blocks: Weighted[],
  gapCount: number,
  pages: PageSummary[],
  pagesTotal: number | null,
): ExtractionStats {
  let weighted = 0
  let weight = 0
  let characters = 0
  let exact = 0
  let reviewBlocks = 0
  for (const b of blocks) {
    const length = b.markdown.length
    const w = Math.max(MIN_WEIGHT, length)
    weighted += b.confidence * w
    weight += w
    characters += length
    if (b.origin === 'file_text') exact += length
    if (b.confidence < REVIEW_THRESHOLD) reviewBlocks += 1
  }
  const pagesRead = pagesTotal === null ? 0 : pages.length
  const coverage = pagesTotal && pagesTotal > 0 ? Math.min(1, pagesRead / pagesTotal) : 1
  return {
    overallConfidence: weight > 0 ? (weighted / weight) * coverage : 0,
    blocks: blocks.length,
    reviewBlocks,
    gaps: gapCount,
    characters,
    exactShare: characters > 0 ? exact / characters : 0,
    pagesTotal,
    pagesRead,
    pagesChecked: pages.filter((p) => p.checked).length,
  }
}

/** Plain readable text of the whole extraction, for search and "copy all". */
export function reportToMarkdown(blocks: Pick<ExtractedBlock, 'page' | 'markdown'>[]) {
  const parts: string[] = []
  let currentPage: number | null | undefined
  for (const b of blocks) {
    if (b.page !== currentPage && b.page !== null) parts.push(`## Page ${b.page}`)
    currentPage = b.page
    parts.push(b.markdown)
  }
  return parts.join('\n\n').trim()
}
