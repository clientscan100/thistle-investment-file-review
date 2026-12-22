import 'server-only'

import { PDFDocument } from 'pdf-lib'
import { getDocumentProxy, getMeta } from 'unpdf'
import { analysePdf, pageText, renderPdfPageAsImage, type PageAnalysis, type TextLine } from '@/lib/documents/pdf-text'
import { UserFacingError } from '@/lib/documents/errors'
import type { OnProgress } from '@/lib/documents/progress'
import type { BlockDraft, BlockKind, ExtractionDraft, GapDraft, PageSummary } from '@/lib/documents/report'
import { findMissingCells } from '@/lib/documents/verify'
import { mapLimit, readPages, readSections, type AiSection } from '@/lib/documents/vision'

const CHUNK_PAGES = 3
const CONCURRENCY = 5
const MAX_LISTED_CELLS = 8

type Chunk = { type: 'digital' | 'image_only'; pages: number[] }

async function subPdf(source: PDFDocument, indices: number[]): Promise<Uint8Array> {
  const out = await PDFDocument.create()
  const pages = await out.copyPages(source, indices)
  pages.forEach((p) => out.addPage(p))
  return out.save()
}

type PdfJsDocument = Awaited<ReturnType<typeof getDocumentProxy>>
type ReaderFile = { data: Uint8Array; mediaType: string }

async function filesForChunk(source: PDFDocument | null, pdf: PdfJsDocument | null, pages: number[]): Promise<ReaderFile[]> {
  if (source) {
    try {
      return [{ data: await subPdf(source, pages.map((page) => page - 1)), mediaType: 'application/pdf' }]
    } catch (error) {
      console.warn('[extract] pdf-lib could not split pages; rendering with PDF.js', error instanceof Error ? error.message : error)
    }
  }
  if (!pdf) throw new UserFacingError('This PDF could not be opened. If it is password-protected, remove the password and try again.')

  const files: ReaderFile[] = []
  for (const page of pages) {
    files.push({ data: await renderPdfPageAsImage(pdf, page), mediaType: 'image/png' })
  }
  return files
}

function describeRange(pages: number[]) {
  return pages.length === 1 ? `Page ${pages[0]}` : `Pages ${pages[0]} to ${pages[pages.length - 1]}`
}

function tableMarkdown(rows: string[][]) {
  const width = Math.max(...rows.map((r) => r.length))
  const cell = (value: string) => value.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()
  const line = (row: string[]) => `| ${Array.from({ length: width }, (_, i) => cell(row[i] ?? '')).join(' | ')} |`
  return [line(rows[0]), `| ${Array.from({ length: width }, () => '---').join(' | ')} |`, ...rows.slice(1).map(line)].join('\n')
}

function joinLines(kind: BlockKind, lines: TextLine[]) {
  const texts = lines.map((l) => l.text)
  return kind === 'heading' || kind === 'paragraph' || kind === 'table' ? texts.join(' ') : texts.join('  \n')
}

const draft = (page: number, kind: BlockKind, markdown: string, confidence: number, lines: TextLine[], extra: Partial<BlockDraft> = {}): BlockDraft => ({
  page,
  kind,
  markdown,
  confidence,
  source: 'pdf_text',
  verification: 'from_pdf_text',
  mismatchDetail: null,
  lineStart: lines.length ? lines[0].n : null,
  lineEnd: lines.length ? lines[lines.length - 1].n : null,
  ...extra,
})

function expandRanges(ranges: { from: number; to: number }[], max: number) {
  const out = new Set<number>()
  for (const { from, to } of ranges) {
    const start = Math.max(1, Math.min(from, to))
    const end = Math.min(max, Math.max(from, to))
    for (let n = start; n <= end; n += 1) out.add(n)
  }
  return [...out].sort((a, b) => a - b)
}

/** Turns the model's grouping of a digital page into sections whose text is the page's own lines. */
function buildDigitalBlocks(analysis: PageAnalysis, sections: AiSection[]): BlockDraft[] {
  const { page, lines } = analysis
  const claimed = new Set<number>()
  const keyed: { key: number; block: BlockDraft }[] = []
  const fullText = pageText(lines)
  let lastKey = 0

  for (const section of sections) {
    const numbers = expandRanges(section.ranges, lines.length).filter((n) => !claimed.has(n))
    const own = numbers.map((n) => lines[n - 1])
    numbers.forEach((n) => claimed.add(n))

    if (section.kind === 'image_or_chart') {
      const description = section.description ?? 'Image or chart'
      const key = own.length ? own[0].n : lastKey + 0.5
      lastKey = key
      keyed.push({
        key,
        block: draft(page, 'figure', description, section.confidence, own, {
          source: 'ai_vision',
          verification: 'image_described',
          note: 'Described by AI. Its contents are not checked against the file.',
        }),
      })
      continue
    }

    if (!own.length) continue
    const key = own[0].n
    lastKey = key
    const kind: BlockKind = section.kind

    if (kind === 'table' && section.rows) {
      const missing = findMissingCells(section.rows, fullText, own.map((l) => l.text).join(' '))
      const markdown = tableMarkdown(section.rows)
      if (missing.length) {
        const listed = missing.slice(0, MAX_LISTED_CELLS).map((c) => `"${c}"`).join(', ')
        keyed.push({
          key,
          block: draft(page, kind, markdown, section.confidence, own, {
            source: 'ai_vision',
            verification: 'mismatch',
            mismatchDetail: `${missing.length} cell${missing.length === 1 ? '' : 's'} not found in the page's own text: ${listed}${missing.length > MAX_LISTED_CELLS ? ', and more' : ''}.`,
          }),
        })
      } else {
        keyed.push({ key, block: draft(page, kind, markdown, section.confidence, own) })
      }
      continue
    }

    keyed.push({ key, block: draft(page, kind, joinLines(kind, own), section.confidence, own) })
  }

  /* Anything the model left out is kept, so no line of the file's own text is dropped. */
  let run: TextLine[] = []
  const flush = () => {
    if (!run.length) return
    keyed.push({
      key: run[0].n,
      block: draft(page, 'other', joinLines('other', run), 0.5, run, { note: 'The AI did not place these lines in a section, so they are shown as they are in the file.' }),
    })
    run = []
  }
  for (const line of lines) {
    if (claimed.has(line.n)) flush()
    else run.push(line)
  }
  flush()

  return keyed.sort((a, b) => a.key - b.key).map((k) => k.block)
}

/** Used when the model could not group a page: the whole page's own text as one section. */
function ungroupedBlocks(analysis: PageAnalysis): BlockDraft[] {
  if (!analysis.lines.length) return []
  return [
    draft(analysis.page, 'other', joinLines('other', analysis.lines), 0.5, analysis.lines, {
      note: 'The AI could not group this page, so its text is shown as one section. Use Read again to retry.',
    }),
  ]
}

export async function extractPdf(bytes: Uint8Array, deadline: number, onProgress?: OnProgress): Promise<ExtractionDraft> {
  let pdf: PdfJsDocument | null = null
  let analysis: PageAnalysis[] | null = null
  try {
    pdf = await getDocumentProxy(new Uint8Array(bytes))
    analysis = await analysePdf(bytes, pdf)
  } catch (error) {
    console.warn('[extract] could not read the text layer', error instanceof Error ? error.message : error)
  }

  let encrypted = false
  if (pdf) {
    try {
      encrypted = Boolean((await getMeta(pdf)).info.EncryptFilterName)
    } catch (error) {
      console.warn('[extract] could not inspect PDF encryption', error instanceof Error ? error.message : error)
    }
  }

  let source: PDFDocument | null = null
  if (!encrypted) {
    try {
      source = await PDFDocument.load(new Uint8Array(bytes), { ignoreEncryption: true, updateMetadata: false })
    } catch (error) {
      console.warn('[extract] pdf-lib could not open the file', error instanceof Error ? error.message : error)
    }
  }
  const pageCount = source?.getPageCount() ?? pdf?.numPages ?? analysis?.length ?? 0
  if (!source && !pdf) {
    throw new UserFacingError('This PDF could not be opened. If it is password-protected, remove the password and try again.')
  }

  const byPage = new Map<number, PageAnalysis>()
  for (let page = 1; page <= pageCount; page += 1) {
    byPage.set(page, analysis?.find((a) => a.page === page) ?? { page, type: 'image_only', lines: [], largestImageShare: 0 })
  }

  const chunks: Chunk[] = []
  for (const type of ['digital', 'image_only'] as const) {
    const pages = [...byPage.values()].filter((a) => a.type === type).map((a) => a.page)
    for (let i = 0; i < pages.length; i += CHUNK_PAGES) chunks.push({ type, pages: pages.slice(i, i + CHUNK_PAGES) })
  }

  const blocksByPage = new Map<number, BlockDraft[]>()
  const handled = new Set<number>()
  const gaps: GapDraft[] = []

  let pagesDone = 0
  const reportRead = () => onProgress?.({ stage: 'reading', unit: 'page', done: pagesDone, total: pageCount })
  reportRead()

  await mapLimit(chunks, CONCURRENCY, async (chunk) => {
    const range = describeRange(chunk.pages)
    if (Date.now() > deadline) {
      gaps.push({ page: chunk.pages[0], kind: 'not_processed', location: range, description: 'Ran out of time before these pages could be read.' })
      chunk.pages.forEach((p) => handled.add(p))
      return
    }

    if (chunk.type === 'digital') {
      let grouped: Awaited<ReturnType<typeof readSections>> | null = null
      try {
        const files = await filesForChunk(source, pdf, chunk.pages)
        grouped = await readSections(files, chunk.pages.map((p) => ({ lines: byPage.get(p)!.lines })))
      } catch (error) {
        console.error('[extract] grouping failed', chunk.pages[0], error instanceof Error ? error.message : error)
      }
      chunk.pages.forEach((page, index) => {
        const entry = grouped?.find((g) => g.page === index + 1)
        const analysisForPage = byPage.get(page)!
        blocksByPage.set(page, entry ? buildDigitalBlocks(analysisForPage, entry.sections) : ungroupedBlocks(analysisForPage))
        handled.add(page)
      })
    } else {
      try {
        const files = await filesForChunk(source, pdf, chunk.pages)
        const pages = await readPages(files, { pageCount: chunk.pages.length })
        for (const p of pages) {
          const page = chunk.pages[Math.min(Math.max(p.page, 1), chunk.pages.length) - 1]
          const blocks: BlockDraft[] = p.blocks.map((b) => ({
            page,
            kind: b.kind,
            markdown: b.markdown,
            confidence: b.confidence,
            source: 'ai_vision',
            verification: b.kind === 'figure' ? 'image_described' : 'ai_read_unverified',
            mismatchDetail: null,
            lineStart: null,
            lineEnd: null,
          }))
          blocksByPage.set(page, [...(blocksByPage.get(page) ?? []), ...blocks])
          gaps.push(...p.gaps.map((g) => ({ page, kind: g.kind, location: g.location || `Page ${page}`, description: g.description })))
          handled.add(page)
        }
      } catch (error) {
        console.error('[extract] pages failed', chunk.pages[0], error instanceof Error ? error.message : error)
        if (error instanceof UserFacingError) throw error
        gaps.push({ page: chunk.pages[0], kind: 'not_processed', location: range, description: 'The AI could not read these pages. Use Read again to retry.' })
        chunk.pages.forEach((p) => handled.add(p))
      }
    }
    pagesDone += chunk.pages.length
    reportRead()
  })

  const blocks: BlockDraft[] = []
  const pages: PageSummary[] = []
  for (let page = 1; page <= pageCount; page += 1) {
    const pageBlocks = blocksByPage.get(page) ?? []
    if (!pageBlocks.length) {
      if (!handled.has(page) || byPage.get(page)?.type === 'image_only') {
        if (!gaps.some((g) => g.kind === 'not_processed' && g.page === page && g.location.includes(String(page)))) {
          const inFailedRange = gaps.some((g) => g.kind === 'not_processed' && g.page !== null && g.page <= page && page <= g.page + CHUNK_PAGES - 1 && handled.has(g.page))
          if (!inFailedRange) {
            gaps.push({ page, kind: 'not_processed', location: `Page ${page}`, description: 'Nothing was read from this page. It may be blank, or it may have been missed.' })
          }
        }
      }
      continue
    }
    blocks.push(...pageBlocks)
    const type = byPage.get(page)!.type
    const weight = pageBlocks.reduce((n, b) => n + Math.max(20, b.markdown.length), 0)
    pages.push({
      page,
      confidence: pageBlocks.reduce((n, b) => n + b.confidence * Math.max(20, b.markdown.length), 0) / weight,
      blocks: pageBlocks.length,
      checked: type === 'digital',
      coverage: type === 'digital' ? 1 : null,
      type,
    })
  }

  return { method: 'pdf', blocks, gaps, pages, pagesTotal: pageCount || null }
}
