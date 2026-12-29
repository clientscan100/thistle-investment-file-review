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

/**
 * Where a section's text came from. `pdf_text` is the PDF's own text layer,
 * `file_text` is the text inside a Word or plain-text file, and `ai_vision` is
 * text the model read from an image or scanned page.
 */
export type BlockSource = 'pdf_text' | 'file_text' | 'ai_vision'

/**
 * How far a section can be trusted.
 * `from_pdf_text` is also used for Word and plain-text files, whose text is exact.
 */
export type Verification = 'from_pdf_text' | 'mismatch' | 'ai_read_unverified' | 'image_described'

export type PageType = 'digital' | 'image_only'

export type ExtractedBlock = {
  id: number
  /** PDF or image page, or null for Word and text files. */
  page: number | null
  kind: BlockKind
  markdown: string
  /** The AI's own score, 0 to 1. Used only to sort sections, never to rate them. */
  confidence: number
  source: BlockSource
  verification: Verification
  /** Which cells, numbers or words failed the check. Null unless `verification` is `mismatch`. */
  mismatchDetail: string | null
  /** Text-layer lines this section was built from (PDF digital pages only). */
  lineStart: number | null
  lineEnd: number | null
  note?: string
}

/** Stored reports from before text-layer reading carry `origin` and `verified` instead. */
type LegacyBlock = Omit<ExtractedBlock, 'source' | 'verification' | 'mismatchDetail' | 'lineStart' | 'lineEnd'> &
  Partial<Pick<ExtractedBlock, 'source' | 'verification' | 'mismatchDetail' | 'lineStart' | 'lineEnd'>> & {
    origin?: 'file_text' | 'ai'
    verified?: boolean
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
  /** How a PDF page was read. Missing on reports made before text-layer reading. */
  type?: PageType
}

export type ExtractionMethod = 'docx' | 'pdf' | 'image' | 'text'

export type ExtractionStats = {
  overallConfidence: number
  blocks: number
  /** Blocks that need checking (see checkReason). Older reports used a wider rule. */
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

/** What a section's verification is called on screen. Word and text files have no PDF, so they say "file". */
export function verificationLabel(verification: Verification, method: ExtractionMethod): string {
  switch (verification) {
    case 'from_pdf_text':
      return method === 'pdf' || method === 'image' ? 'From PDF text' : 'From file text'
    case 'mismatch':
      return 'Mismatch'
    case 'ai_read_unverified':
      return 'Read from image - not checked against text'
    case 'image_described':
      return 'Image - described by AI'
  }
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

type CheckableBlock = Pick<ExtractedBlock, 'verification' | 'kind' | 'markdown'>

/** Why a section is waiting for a person: it disagrees with the file, or it was read from an image and holds data. */
export type CheckReason = 'mismatch' | 'image_read'

const DATA_KINDS: ReadonlySet<BlockKind> = new Set(['table', 'form_field', 'signature'])
const LABEL_KINDS: ReadonlySet<BlockKind> = new Set(['heading', 'header_footer'])

/**
 * True when a section read from an image could change the review: a table, form field or signature,
 * or any other section with a figure in it. Headings, headers and footers never count.
 */
export function holdsData(block: Pick<ExtractedBlock, 'kind' | 'markdown'>) {
  if (LABEL_KINDS.has(block.kind)) return false
  return DATA_KINDS.has(block.kind) || /[0-9]/.test(block.markdown)
}

/** Must stay in step with public.document_open_checks (supabase/migrations/015_open_checks.sql). */
export function checkReason(block: CheckableBlock): CheckReason | null {
  if (block.verification === 'mismatch') return 'mismatch'
  if (block.verification === 'ai_read_unverified' && holdsData(block)) return 'image_read'
  return null
}

/** A section the adviser should look at. */
export function needsChecking(block: CheckableBlock) {
  return checkReason(block) !== null
}

/** Open checks per document, as stored in client_documents.open_checks. */
export type OpenChecks = { mismatch: number; image: number }

export function parseOpenChecks(value: unknown): OpenChecks | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const { mismatch, image } = value as Record<string, unknown>
  return { mismatch: Number(mismatch) || 0, image: Number(image) || 0 }
}

/** A section someone has compared with the original file and signed off. */
export type BlockCheck = { by: string; name: string; at: string }

/** Keyed by block id. Stored apart from the report, and cleared whenever the file is read again. */
export type BlockChecks = Record<string, BlockCheck>

/** Stored checks come from the database as untyped JSON, so keep only well-formed entries. */
export function parseBlockChecks(value: unknown): BlockChecks {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  const checks: BlockChecks = {}
  for (const [id, entry] of Object.entries(value)) {
    if (!entry || typeof entry !== 'object') continue
    const { by, name, at } = entry as Partial<BlockCheck>
    if (typeof by === 'string' && typeof name === 'string' && typeof at === 'string') checks[id] = { by, name, at }
  }
  return checks
}

/** A section that needs checking and nobody has checked yet. */
export function isOpenToCheck(block: CheckableBlock & Pick<ExtractedBlock, 'id'>, checks: BlockChecks) {
  return needsChecking(block) && !checks[String(block.id)]
}

/** True for a PDF read before text-layer reading existed. Reading it again gives the newer result. */
export function isOlderPdfReading(report: Pick<ExtractionReport, 'method' | 'pages'>) {
  return report.method === 'pdf' && report.pages.length > 0 && report.pages.every((p) => !p.type)
}

/** Gives every block of an older stored report the fields the current view relies on. */
export function normalizeReport(report: ExtractionReport): ExtractionReport {
  const blocks = (report.blocks as LegacyBlock[]).map((b): ExtractedBlock => {
    if (b.source && b.verification) {
      return { ...b, source: b.source, verification: b.verification, mismatchDetail: b.mismatchDetail ?? null, lineStart: b.lineStart ?? null, lineEnd: b.lineEnd ?? null }
    }
    const exactText = b.origin === 'file_text'
    const pageChecked = report.pages.some((p) => p.page === b.page && p.checked)
    const verification: Verification =
      b.verified || exactText
        ? 'from_pdf_text'
        : b.kind === 'figure'
          ? 'image_described'
          : pageChecked && hasEnoughToCompare(b.markdown)
            ? 'mismatch'
            : 'ai_read_unverified'
    return {
      ...b,
      source: exactText ? (report.method === 'pdf' ? 'pdf_text' : 'file_text') : 'ai_vision',
      verification,
      mismatchDetail: null,
      lineStart: null,
      lineEnd: null,
    }
  })
  return { ...report, blocks }
}

type Weighted = Pick<ExtractedBlock, 'confidence' | 'markdown' | 'source' | 'verification' | 'kind'>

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
    if (b.source !== 'ai_vision') exact += length
    if (needsChecking(b)) reviewBlocks += 1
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
