import 'server-only'

import { extractDocx } from '@/lib/documents/extract-docx'
import { extractPdf } from '@/lib/documents/extract-pdf'
import { UserFacingError } from '@/lib/documents/errors'
import type { OnProgress } from '@/lib/documents/progress'
import {
  computeStats,
  type BlockDraft,
  type ExtractionDraft,
  type ExtractionGap,
  type ExtractionReport,
  type GapDraft,
} from '@/lib/documents/report'
import { findMasked, findUnclear } from '@/lib/documents/verify'
import { readPages } from '@/lib/documents/vision'

export { UserFacingError }

const WORD_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const MAX_STORED_CHARS = 1_500_000

async function extractImage(bytes: Uint8Array, mimeType: string): Promise<ExtractionDraft> {
  const [page] = await readPages({ data: bytes, mediaType: mimeType }, { pageCount: 1 })
  const blocks: BlockDraft[] = (page?.blocks ?? []).map((b) => ({
    page: 1,
    kind: b.kind,
    markdown: b.markdown,
    confidence: b.confidence,
    source: 'ai_vision',
    verification: b.kind === 'figure' ? 'image_described' : 'ai_read_unverified',
    mismatchDetail: null,
    lineStart: null,
    lineEnd: null,
  }))
  const gaps: GapDraft[] = (page?.gaps ?? []).map((g) => ({ page: 1, kind: g.kind, location: g.location || 'Image', description: g.description }))
  const total = blocks.reduce((n, b) => n + b.markdown.length, 0)
  return {
    method: 'image',
    blocks,
    gaps,
    pages: blocks.length
      ? [
          {
            page: 1,
            confidence: blocks.reduce((n, b) => n + b.confidence * Math.max(20, b.markdown.length), 0) / blocks.reduce((n, b) => n + Math.max(20, b.markdown.length), 0 || total || 1),
            blocks: blocks.length,
            checked: false,
            coverage: null,
          },
        ]
      : [],
    pagesTotal: 1,
  }
}

function extractPlainText(bytes: Uint8Array): ExtractionDraft {
  const text = new TextDecoder().decode(bytes)
  const blocks: BlockDraft[] = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((markdown) => ({ page: null, kind: 'paragraph' as const, markdown, confidence: 1, source: 'file_text' as const, verification: 'from_pdf_text' as const, mismatchDetail: null, lineStart: null, lineEnd: null }))
  return { method: 'text', blocks, gaps: [], pages: [], pagesTotal: null }
}

/** Adds gaps for text the file itself hides, and for anything the model marked as unclear. */
function addTextChecks(blocks: BlockDraft[], gaps: GapDraft[]) {
  for (const block of blocks) {
    for (const context of findMasked(block.markdown)) {
      gaps.push({ page: block.page, kind: 'masked', location: block.page ? `Page ${block.page}` : 'Document text', description: `Text is hidden in the original (shown as asterisks or similar): ${context}` })
    }
    for (const { context } of findUnclear(block.markdown)) {
      gaps.push({ page: block.page, kind: 'illegible', location: block.page ? `Page ${block.page}` : 'Document text', description: `Text that could not be read with certainty: ${context}` })
    }
  }
}

function finalize(draft: ExtractionDraft): ExtractionReport {
  const gapDrafts = [...draft.gaps]
  addTextChecks(draft.blocks, gapDrafts)

  const seen = new Set<string>()
  const gaps: ExtractionGap[] = gapDrafts
    .filter((g) => {
      const key = `${g.kind}|${g.page}|${g.location}|${g.description}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .sort((a, b) => (a.page ?? Number.MAX_SAFE_INTEGER) - (b.page ?? Number.MAX_SAFE_INTEGER))
    .map((g, i) => ({ ...g, id: i + 1 }))

  const blocks = draft.blocks.map((b, i) => ({ ...b, id: i + 1, confidence: Math.min(1, Math.max(0, b.confidence)) }))
  return {
    version: 1,
    method: draft.method,
    blocks,
    gaps,
    pages: draft.pages,
    stats: computeStats(blocks, gaps.length, draft.pages, draft.pagesTotal),
  }
}

/** Reads an uploaded file and returns every block of content with its confidence, plus everything that could not be extracted. */
export async function extractDocument(bytes: Uint8Array, mimeType: string, deadline: number, onProgress?: OnProgress): Promise<ExtractionReport> {
  let draft: ExtractionDraft
  try {
    if (mimeType === 'application/pdf') draft = await extractPdf(bytes, deadline, onProgress)
    else if (mimeType.startsWith('image/')) draft = await extractImage(bytes, mimeType)
    else if (mimeType === WORD_MIME) draft = await extractDocx(bytes, deadline, onProgress)
    else if (mimeType === 'text/plain') draft = extractPlainText(bytes)
    else throw new UserFacingError('This file type cannot be read.')
  } catch (error) {
    if (error instanceof UserFacingError) throw error
    throw error
  }

  if (!draft.blocks.length) {
    const notRead = draft.gaps.some((g) => g.kind === 'not_processed')
    throw new UserFacingError(
      notRead ? 'The AI could not read this document. Please try again.' : 'No readable content was found in this file.',
    )
  }

  let total = 0
  const kept: BlockDraft[] = []
  let truncated = false
  for (const b of draft.blocks) {
    if (total + b.markdown.length > MAX_STORED_CHARS) {
      truncated = true
      break
    }
    total += b.markdown.length
    kept.push(b)
  }
  if (truncated) {
    draft.gaps.push({ page: null, kind: 'not_processed', location: 'End of document', description: 'The document is very long, so the extraction stops part-way through. Split the file into smaller parts to capture the rest.' })
  }
  return finalize({ ...draft, blocks: kept })
}
