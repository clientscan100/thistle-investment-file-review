import 'server-only'

import { getDocumentProxy, getResolvedPDFJS, renderPageAsImage } from 'unpdf'
import type { PageType } from '@/lib/documents/report'

/** A digital page needs at least this many characters of its own text. */
const MIN_TEXT_CHARS = 200
/** A shorter page (a cover, signature page or an empty form section with only a heading) is still digital when it has this much text and no sizeable image. */
const MIN_SHORT_PAGE_CHARS = 10
const MAX_SHORT_PAGE_IMAGE_SHARE = 0.25
/** A single image covering more than this share of the page makes it an image page. */
const MAX_IMAGE_SHARE = 0.5
/** Horizontal gap, in text heights, that starts a new line (a table cell or a column). */
const SPLIT_GAP = 2.5
const SPACE_GAP = 0.15

export type TextLine = {
  /** Number within the page, starting at 1, in top to bottom then left to right order. */
  n: number
  text: string
  /** Distance from the left edge of the page, in points. */
  x: number
}

export type PageAnalysis = {
  page: number
  type: PageType
  lines: TextLine[]
  /** Share of the page covered by the largest single image, 0 to 1. */
  largestImageShare: number
}

type Item = { str: string; x: number; y: number; width: number; height: number }
type Matrix = [number, number, number, number, number, number]

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]

/** `a` applied first, then `b`. */
function multiply(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[1] * b[2],
    a[0] * b[1] + a[1] * b[3],
    a[2] * b[0] + a[3] * b[2],
    a[2] * b[1] + a[3] * b[3],
    a[4] * b[0] + a[5] * b[2] + b[4],
    a[4] * b[1] + a[5] * b[3] + b[5],
  ]
}

function linesFromItems(items: Item[]): TextLine[] {
  const filled = items.filter((i) => i.str.trim().length > 0)
  filled.sort((a, b) => b.y - a.y || a.x - b.x)

  const rows: Item[][] = []
  for (const item of filled) {
    const row = rows[rows.length - 1]
    const tolerance = Math.max(2, (row?.[0]?.height ?? item.height) * 0.5)
    if (row && Math.abs(row[0].y - item.y) <= tolerance) row.push(item)
    else rows.push([item])
  }

  const lines: TextLine[] = []
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x)
    let text = ''
    let start = row[0].x
    let end = row[0].x
    let height = row[0].height
    const flush = () => {
      const trimmed = text.replace(/\s+/g, ' ').trim()
      if (trimmed) lines.push({ n: lines.length + 1, text: trimmed, x: Math.round(start) })
    }
    for (const item of row) {
      const gap = item.x - end
      const unit = Math.max(height, item.height, 1)
      if (text && gap > unit * SPLIT_GAP) {
        flush()
        text = ''
        start = item.x
      } else if (text && gap > unit * SPACE_GAP && !/\s$/.test(text) && !/^\s/.test(item.str)) {
        text += ' '
      }
      text += item.str
      end = item.x + item.width
      height = item.height || height
    }
    flush()
  }
  return lines
}

/** Share of the page covered by the largest image, found by following the page's drawing instructions. */
async function largestImageShare(page: Awaited<ReturnType<Awaited<ReturnType<typeof getDocumentProxy>>['getPage']>>): Promise<number> {
  const { OPS } = await getResolvedPDFJS()
  const [x0, y0, x1, y1] = page.view
  const pageArea = Math.max(1, (x1 - x0) * (y1 - y0))
  const imageOps = new Set<number>(
    [OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject, OPS.paintImageXObjectRepeat].filter(
      (op): op is number => typeof op === 'number',
    ),
  )

  const list = await page.getOperatorList()
  let ctm: Matrix = IDENTITY
  const stack: Matrix[] = []
  let largest = 0

  for (let i = 0; i < list.fnArray.length; i += 1) {
    const op = list.fnArray[i]
    const args = list.argsArray[i] as unknown[] | null
    if (op === OPS.save) stack.push(ctm)
    else if (op === OPS.restore) ctm = stack.pop() ?? IDENTITY
    else if (op === OPS.transform && Array.isArray(args) && args.length >= 6) ctm = multiply(args.slice(0, 6) as Matrix, ctm)
    else if (op === OPS.paintFormXObjectBegin) {
      stack.push(ctm)
      const matrix = Array.isArray(args) ? (args[0] as number[] | null) : null
      if (matrix && matrix.length >= 6) ctm = multiply(matrix.slice(0, 6) as Matrix, ctm)
    } else if (op === OPS.paintFormXObjectEnd) ctm = stack.pop() ?? IDENTITY
    else if (imageOps.has(op)) {
      const xs: number[] = []
      const ys: number[] = []
      for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        xs.push(ctm[0] * u + ctm[2] * v + ctm[4])
        ys.push(ctm[1] * u + ctm[3] * v + ctm[5])
      }
      const width = Math.min(x1, Math.max(...xs)) - Math.max(x0, Math.min(...xs))
      const height = Math.min(y1, Math.max(...ys)) - Math.max(y0, Math.min(...ys))
      if (width > 0 && height > 0) largest = Math.max(largest, (width * height) / pageArea)
    }
  }
  return Math.min(1, largest)
}

export function classifyPage(lines: TextLine[], imageShare: number): PageType {
  if (imageShare > MAX_IMAGE_SHARE) return 'image_only'
  const characters = lines.reduce((n, l) => n + l.text.replace(/\s/g, '').length, 0)
  if (characters >= MIN_TEXT_CHARS) return 'digital'
  if (characters >= MIN_SHORT_PAGE_CHARS && imageShare < MAX_SHORT_PAGE_IMAGE_SHARE) return 'digital'
  return 'image_only'
}

/** Reads every page's own text with its position and decides whether the page is digital or image-only. */
export async function analysePdf(
  bytes: Uint8Array,
  document?: Awaited<ReturnType<typeof getDocumentProxy>>,
): Promise<PageAnalysis[]> {
  const pdf = document ?? (await getDocumentProxy(new Uint8Array(bytes)))
  const results: PageAnalysis[] = []
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const page = await pdf.getPage(number)
    const content = await page.getTextContent()
    const items: Item[] = []
    for (const raw of content.items) {
      if (!('str' in raw)) continue
      items.push({ str: raw.str, x: raw.transform[4], y: raw.transform[5], width: raw.width, height: raw.height || Math.abs(raw.transform[3]) })
    }
    const lines = linesFromItems(items)
    let share = 0
    try {
      share = await largestImageShare(page)
    } catch (error) {
      console.warn('[extract] could not measure images on page', number, error instanceof Error ? error.message : error)
    }
    results.push({ page: number, type: classifyPage(lines, share), lines, largestImageShare: share })
    page.cleanup()
  }
  return results
}

/** Renders one page for vision models when the PDF cannot be split safely. */
const MAX_RENDER_PIXELS = 8_388_608

export async function renderPdfPageAsImage(
  pdf: Awaited<ReturnType<typeof getDocumentProxy>>,
  pageNumber: number,
): Promise<Uint8Array> {
  const page = await pdf.getPage(pageNumber)
  const viewport = page.getViewport({ scale: 1 })
  page.cleanup()
  const pageArea = Math.max(1, viewport.width * viewport.height)
  const scale = Math.min(1, Math.sqrt(MAX_RENDER_PIXELS / pageArea))

  return renderPageAsImage(pdf, pageNumber, {
    canvasImport: () => import('@napi-rs/canvas'),
    format: 'png',
    scale,
    maxCanvasPixels: MAX_RENDER_PIXELS,
  })
}

/** Page text with one line per row, for checking table cells against. */
export function pageText(lines: TextLine[]) {
  return lines.map((l) => l.text).join('\n')
}
