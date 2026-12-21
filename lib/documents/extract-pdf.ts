import 'server-only'

import { PDFDocument } from 'pdf-lib'
import { extractText, getDocumentProxy } from 'unpdf'
import type { OnProgress } from '@/lib/documents/progress'
import type { BlockDraft, ExtractionDraft, GapDraft, PageSummary } from '@/lib/documents/report'
import { buildReference, findMissing, MIN_REFERENCE_TOKENS, supportRatio, type Reference } from '@/lib/documents/verify'
import { mapLimit, readPages, type AiPage } from '@/lib/documents/vision'

const CHUNK_PAGES = 3
const CONCURRENCY = 5
const MAX_RETRY_PAGES = 12
/** Pages below this share of the PDF's own text are read a second time. */
const RETRY_BELOW_COVERAGE = 0.95
const GAP_BELOW_COVERAGE = 0.92
const MIN_MISSING_TO_FLAG = 3
const VERIFIED_AT = 0.97
const REVIEW_BELOW_SUPPORT = 0.85

type PageResult = { blocks: BlockDraft[]; gaps: GapDraft[] }

async function textLayer(bytes: Uint8Array): Promise<string[] | null> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes))
    const { text } = await extractText(pdf, { mergePages: false })
    return text
  } catch (error) {
    console.warn('[extract] no text layer', error instanceof Error ? error.message : error)
    return null
  }
}

async function subPdf(source: PDFDocument, indices: number[]): Promise<Uint8Array> {
  const out = await PDFDocument.create()
  const pages = await out.copyPages(source, indices)
  pages.forEach((p) => out.addPage(p))
  return out.save()
}

function toResult(page: AiPage, pageNumber: number): PageResult {
  return {
    blocks: page.blocks.map((b) => ({
      page: pageNumber,
      kind: b.kind,
      markdown: b.markdown,
      confidence: b.confidence,
      origin: 'ai' as const,
      verified: false,
    })),
    gaps: page.gaps.map((g) => ({ page: pageNumber, kind: g.kind, location: g.location || `Page ${pageNumber}`, description: g.description })),
  }
}

/** Cross-checks each block against the PDF's own text and caps or lifts its confidence accordingly. */
function verifyPage(result: PageResult, reference: Reference | null) {
  if (!reference) return { coverage: null as number | null, missing: [] as string[] }
  for (const block of result.blocks) {
    if (block.kind === 'figure') continue
    const support = supportRatio(block.markdown, reference)
    if (support === null) continue
    if (support >= VERIFIED_AT) {
      block.verified = true
      block.confidence = Math.max(block.confidence, 0.98)
    } else {
      block.confidence = Math.min(block.confidence, support)
      if (support < REVIEW_BELOW_SUPPORT) block.note = 'Some words or numbers here do not appear in the PDF’s own text. Check against the original.'
    }
  }
  return { coverage: null, missing: [] }
}

function coverageFor(result: PageResult, pageText: string, reference: Reference | null) {
  if (!reference) return { coverage: null as number | null, missing: [] as string[] }
  const extraction = buildReference(result.blocks.map((b) => b.markdown).join('\n'))
  const report = findMissing(pageText, extraction)
  return { coverage: report.coverage, missing: report.missing }
}

export async function extractPdf(bytes: Uint8Array, deadline: number, onProgress?: OnProgress): Promise<ExtractionDraft> {
  const texts = await textLayer(bytes)

  let source: PDFDocument | null = null
  try {
    source = await PDFDocument.load(new Uint8Array(bytes), { ignoreEncryption: true, updateMetadata: false })
  } catch (error) {
    console.warn('[extract] pdf-lib could not open the file', error instanceof Error ? error.message : error)
  }
  const pageCount = source?.getPageCount() ?? texts?.length ?? 0

  const results = new Map<number, PageResult>()
  const gaps: GapDraft[] = []

  const chunks: { start: number; count: number }[] = []
  if (source) {
    for (let start = 1; start <= pageCount; start += CHUNK_PAGES) chunks.push({ start, count: Math.min(CHUNK_PAGES, pageCount - start + 1) })
  } else {
    chunks.push({ start: 1, count: Math.max(1, pageCount) })
  }

  let pagesDone = 0
  const reportRead = () => onProgress?.({ stage: 'reading', unit: 'page', done: pagesDone, total: pageCount })
  reportRead()

  await mapLimit(chunks, CONCURRENCY, async (chunk) => {
    const range = chunk.count === 1 ? `Page ${chunk.start}` : `Pages ${chunk.start} to ${chunk.start + chunk.count - 1}`
    if (Date.now() > deadline) {
      gaps.push({ page: chunk.start, kind: 'not_processed', location: range, description: 'Ran out of time before these pages could be read.' })
      return
    }
    try {
      const data = source
        ? await subPdf(source, Array.from({ length: chunk.count }, (_, i) => chunk.start - 1 + i))
        : new Uint8Array(bytes)
      const pages = await readPages({ data, mediaType: 'application/pdf' }, { pageCount: chunk.count })
      for (const p of pages) {
        const number = chunk.start + Math.min(Math.max(p.page, 1), chunk.count) - 1
        const next = toResult(p, number)
        const existing = results.get(number)
        if (existing) {
          existing.blocks.push(...next.blocks)
          existing.gaps.push(...next.gaps)
        } else {
          results.set(number, next)
        }
      }
    } catch (error) {
      console.error('[extract] pages failed', chunk.start, error instanceof Error ? error.message : error)
      gaps.push({ page: chunk.start, kind: 'not_processed', location: range, description: 'The AI could not read these pages. Use Read again to retry.' })
    }
    pagesDone += chunk.count
    reportRead()
  })

  if (!results.size) return { method: 'pdf', blocks: [], gaps, pages: [], pagesTotal: pageCount || null }

  const referenceFor = (page: number): { text: string; reference: Reference } | null => {
    const text = texts?.[page - 1]
    if (!text) return null
    const reference = buildReference(text)
    return reference.tokenCount >= MIN_REFERENCE_TOKENS ? { text, reference } : null
  }

  /* Check every page, then read again any page that appears to have missed text. */
  const coverage = new Map<number, number | null>()
  const missingByPage = new Map<number, string[]>()
  const pageNumbers = [...results.keys()].sort((a, b) => a - b)

  for (const page of pageNumbers) {
    const result = results.get(page)!
    const ref = referenceFor(page)
    verifyPage(result, ref?.reference ?? null)
    const c = ref ? coverageFor(result, ref.text, ref.reference) : { coverage: null, missing: [] }
    coverage.set(page, c.coverage)
    missingByPage.set(page, c.missing)
  }

  const retryPages = pageNumbers
    .filter((p) => {
      const c = coverage.get(p)
      return c !== null && c !== undefined && c < RETRY_BELOW_COVERAGE && (missingByPage.get(p)?.length ?? 0) >= MIN_MISSING_TO_FLAG
    })
    .slice(0, MAX_RETRY_PAGES)

  if (source && retryPages.length) {
    let rechecked = 0
    const reportCheck = () => onProgress?.({ stage: 'checking', unit: 'page', done: rechecked, total: retryPages.length })
    reportCheck()
    await mapLimit(retryPages, CONCURRENCY, async (page) => {
      if (Date.now() > deadline) return
      try {
        const data = await subPdf(source!, [page - 1])
        const [again] = await readPages({ data, mediaType: 'application/pdf' }, { pageCount: 1, missing: missingByPage.get(page) })
        if (!again) return
        const candidate = toResult(again, page)
        const ref = referenceFor(page)
        if (!ref) return
        verifyPage(candidate, ref.reference)
        const c = coverageFor(candidate, ref.text, ref.reference)
        if ((c.coverage ?? 0) > (coverage.get(page) ?? 0)) {
          results.set(page, candidate)
          coverage.set(page, c.coverage)
          missingByPage.set(page, c.missing)
        }
      } catch (error) {
        console.warn('[extract] re-read failed', page, error instanceof Error ? error.message : error)
      } finally {
        rechecked += 1
        reportCheck()
      }
    })
  }

  const blocks: BlockDraft[] = []
  const pages: PageSummary[] = []

  for (const page of pageNumbers) {
    const result = results.get(page)!
    blocks.push(...result.blocks)
    gaps.push(...result.gaps)

    const pageCoverage = coverage.get(page) ?? null
    const missing = missingByPage.get(page) ?? []
    if (pageCoverage !== null && pageCoverage < GAP_BELOW_COVERAGE && missing.length >= MIN_MISSING_TO_FLAG) {
      gaps.push({
        page,
        kind: 'omitted',
        location: `Page ${page}`,
        description: `The PDF’s own text contains ${missing.length} words or numbers that are not in the extraction, including: ${missing.slice(0, 12).join(', ')}.`,
      })
    }

    let weighted = 0
    let weight = 0
    for (const b of result.blocks) {
      const w = Math.max(20, b.markdown.length)
      weighted += b.confidence * w
      weight += w
    }
    const checked = pageCoverage !== null
    pages.push({
      page,
      confidence: weight ? weighted / weight : 0,
      blocks: result.blocks.length,
      checked,
      coverage: pageCoverage,
    })
  }

  const returned = new Set(pageNumbers)
  const skipped = new Set(gaps.filter((g) => g.kind === 'not_processed').map((g) => g.page))
  for (let p = 1; p <= pageCount; p += 1) {
    if (!returned.has(p) && !skipped.has(p) && !chunks.some((c) => c.start === p && skipped.has(c.start))) {
      const inFailedChunk = chunks.some((c) => p >= c.start && p < c.start + c.count && skipped.has(c.start))
      if (!inFailedChunk) {
        gaps.push({ page: p, kind: 'not_processed', location: `Page ${p}`, description: 'The AI returned nothing for this page. It may be blank, or it may have been missed.' })
      }
    }
  }

  return { method: 'pdf', blocks, gaps, pages, pagesTotal: pageCount || null }
}
