import 'server-only'

import { createHash } from 'node:crypto'
import JSZip from 'jszip'
import mammoth from 'mammoth'
import { parse, HTMLElement, TextNode, type Node } from 'node-html-parser'
import type { BlockDraft, BlockKind, ExtractionDraft, GapDraft } from '@/lib/documents/report'
import { buildReference, findMissing } from '@/lib/documents/verify'
import type { OnProgress } from '@/lib/documents/progress'
import { mapLimit, readPages } from '@/lib/documents/vision'

const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp'])
const MIN_IMAGE_BYTES = 1500
const MAX_IMAGES = 60
const IMAGE_CONCURRENCY = 4
const RECOVERY_MIN_TOKENS = 3
const RECOVERY_COVERAGE = 0.7

type Draft = BlockDraft & { imageIndex?: number; context?: string }
type EmbeddedImage = { buffer: Buffer; contentType: string; hash: string }

const exact = (kind: BlockKind, markdown: string, note?: string): BlockDraft => ({
  page: null,
  kind,
  markdown,
  confidence: 1,
  source: 'file_text',
  verification: 'from_pdf_text',
  mismatchDetail: null,
  lineStart: null,
  lineEnd: null,
  note,
})

/* ---------- HTML to Markdown blocks ---------- */

function inline(node: Node, onImage: (src: string) => void): string {
  if (node instanceof TextNode) return node.text
  if (!(node instanceof HTMLElement)) return ''
  const tag = node.tagName?.toLowerCase()
  if (tag === 'img') {
    onImage(node.getAttribute('src') ?? '')
    return ''
  }
  if (tag === 'br') return '\n'
  const inner = node.childNodes.map((c) => inline(c, onImage)).join('')
  if (!inner.trim()) return inner
  if (tag === 'strong' || tag === 'b') return `**${inner.trim()}**`
  if (tag === 'em' || tag === 'i') return `*${inner.trim()}*`
  if (tag === 'a') {
    const href = node.getAttribute('href')
    return href && !href.startsWith('#') ? `[${inner}](${href})` : inner
  }
  return inner
}

function cellText(cell: HTMLElement, onImage: (src: string) => void) {
  const parts = cell.childNodes.map((c) => inline(c, onImage).trim()).filter(Boolean)
  return parts.join(' / ').replace(/\s*\n\s*/g, ' ').replace(/\|/g, '\\|')
}

function tableToMarkdown(table: HTMLElement, onImage: (src: string) => void): string {
  const rows = table.querySelectorAll('tr').map((tr) => {
    const cells: string[] = []
    for (const cell of tr.childNodes) {
      if (!(cell instanceof HTMLElement)) continue
      const tag = cell.tagName?.toLowerCase()
      if (tag !== 'td' && tag !== 'th') continue
      cells.push(cellText(cell, onImage))
      const span = Number.parseInt(cell.getAttribute('colspan') ?? '1', 10)
      for (let i = 1; i < (Number.isFinite(span) ? span : 1) && i < 50; i += 1) cells.push('')
    }
    return cells
  })
  const width = Math.max(0, ...rows.map((r) => r.length))
  if (!width || !rows.length) return ''
  const pad = (r: string[]) => [...r, ...Array(width - r.length).fill('')]
  const line = (r: string[]) => `| ${pad(r).join(' | ')} |`
  const [head, ...body] = rows
  return [line(head), `| ${Array(width).fill('---').join(' | ')} |`, ...body.map(line)].join('\n')
}

function listToMarkdown(list: HTMLElement, depth: number, onImage: (src: string) => void): string {
  const ordered = list.tagName?.toLowerCase() === 'ol'
  const lines: string[] = []
  let n = 1
  for (const li of list.childNodes) {
    if (!(li instanceof HTMLElement) || li.tagName?.toLowerCase() !== 'li') continue
    const nested: string[] = []
    const text = li.childNodes
      .map((c) => {
        if (c instanceof HTMLElement && /^(ul|ol)$/i.test(c.tagName ?? '')) {
          nested.push(listToMarkdown(c, depth + 1, onImage))
          return ''
        }
        return inline(c, onImage)
      })
      .join('')
      .replace(/\s+/g, ' ')
      .trim()
    lines.push(`${'  '.repeat(depth)}${ordered ? `${n}.` : '-'} ${text}`)
    lines.push(...nested)
    n += 1
  }
  return lines.join('\n')
}

function htmlToDrafts(html: string, images: EmbeddedImage[]): Draft[] {
  const drafts: Draft[] = []
  let recentText = ''

  const push = (kind: BlockKind, markdown: string) => {
    const text = markdown.trim()
    if (!text) return
    drafts.push({ ...exact(kind, text) })
    recentText = text.slice(-240)
  }
  const pushImage = (src: string) => {
    const index = Number.parseInt(src.replace('img:', ''), 10)
    if (!Number.isInteger(index) || !images[index]) return
    drafts.push({ ...exact('figure', ''), imageIndex: index, context: recentText })
  }

  const walk = (el: HTMLElement) => {
    for (const node of el.childNodes) {
      if (!(node instanceof HTMLElement)) {
        if (node instanceof TextNode && node.text.trim()) push('paragraph', node.text)
        continue
      }
      const tag = node.tagName?.toLowerCase() ?? ''
      const heading = /^h([1-6])$/.exec(tag)
      if (heading) {
        const text = inline(node, pushImage).replace(/\s+/g, ' ').trim()
        if (text) push('heading', `${'#'.repeat(Number(heading[1]))} ${text}`)
      } else if (tag === 'p') {
        // Text before an image is flushed first so figures keep their place in the flow.
        let buffer = ''
        const flush = () => {
          if (buffer.trim()) push('paragraph', buffer.replace(/[ \t]+/g, ' ').trim())
          buffer = ''
        }
        for (const child of node.childNodes) {
          buffer += inline(child, (src) => {
            flush()
            pushImage(src)
          })
        }
        flush()
      } else if (tag === 'ul' || tag === 'ol') {
        const afterImages: string[] = []
        const md = listToMarkdown(node, 0, (src) => afterImages.push(src))
        push('list', md)
        afterImages.forEach(pushImage)
      } else if (tag === 'table') {
        const afterImages: string[] = []
        const md = tableToMarkdown(node, (src) => afterImages.push(src))
        push('table', md)
        afterImages.forEach(pushImage)
      } else {
        walk(node)
      }
    }
  }
  walk(parse(html))
  return drafts
}

/* ---------- Raw XML helpers ---------- */

function decodeXml(text: string) {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(Number.parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number.parseInt(d, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

const XML_TOKEN = /<w:p(?=[\s>/])[^>]*?(\/?)>|<\/w:p>|<w:t(?=[\s>])[^>]*>([^<]*)<\/w:t>|<w:tab\s*\/>|<w:(?:br|cr)\b[^>]*\/?>/g

/** Every paragraph's text, including text boxes nested inside other paragraphs. */
function xmlParagraphs(xml: string): string[] {
  const out: string[] = []
  const stack: string[] = []
  for (const m of xml.matchAll(XML_TOKEN)) {
    const token = m[0]
    if (token.startsWith('<w:p')) {
      if (m[1] !== '/') stack.push('')
    } else if (token === '</w:p>') {
      const text = stack.pop()
      if (text !== undefined && text.trim()) out.push(decodeXml(text).replace(/\s+/g, ' ').trim())
    } else if (stack.length) {
      const last = stack.length - 1
      if (m[2] !== undefined) stack[last] += m[2]
      else stack[last] += ' '
    }
  }
  return out
}

function normaliseKey(text: string) {
  return text.toLowerCase().replace(/\W+/g, '')
}

/** Native Word charts keep their data in the file, so it can be read exactly. */
function chartToMarkdown(xml: string): string | null {
  const values = (fragment: string) => [...fragment.matchAll(/<c:v>([^<]*)<\/c:v>/g)].map((m) => decodeXml(m[1]))
  const title = /<c:title>([\s\S]*?)<\/c:title>/.exec(xml)
  const titleText = title ? [...title[1].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => decodeXml(m[1])).join('') : ''
  const series = [...xml.matchAll(/<c:ser>([\s\S]*?)<\/c:ser>/g)].map((m) => {
    const body = m[1]
    const name = /<c:tx>([\s\S]*?)<\/c:tx>/.exec(body)
    const cat = /<c:(?:cat|xVal)>([\s\S]*?)<\/c:(?:cat|xVal)>/.exec(body)
    const val = /<c:(?:val|yVal)>([\s\S]*?)<\/c:(?:val|yVal)>/.exec(body)
    return { name: name ? values(name[1]).join(' ') : 'Series', cats: cat ? values(cat[1]) : [], vals: val ? values(val[1]) : [] }
  })
  if (!series.length) return null
  const cats = series.reduce((longest, s) => (s.cats.length > longest.length ? s.cats : longest), [] as string[])
  const rows = Math.max(cats.length, ...series.map((s) => s.vals.length))
  const lines = [
    `| Category | ${series.map((s) => s.name.replace(/\|/g, '\\|')).join(' | ')} |`,
    `| --- | ${series.map(() => '---').join(' | ')} |`,
  ]
  for (let i = 0; i < rows; i += 1) lines.push(`| ${cats[i] ?? ''} | ${series.map((s) => s.vals[i] ?? '').join(' | ')} |`)
  return `${titleText ? `**Chart: ${titleText}**\n\n` : '**Chart**\n\n'}${lines.join('\n')}`
}

/* ---------- Main ---------- */

export async function extractDocx(bytes: Uint8Array, deadline: number, onProgress?: OnProgress): Promise<ExtractionDraft> {
  const images: EmbeddedImage[] = []
  const gaps: GapDraft[] = []

  const converted = await mammoth.convertToHtml(
    { buffer: Buffer.from(bytes) },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        const buffer = await image.readAsBuffer()
        images.push({ buffer, contentType: image.contentType, hash: createHash('sha256').update(buffer).digest('hex') })
        return { src: `img:${images.length - 1}` }
      }),
    },
  )

  let drafts = htmlToDrafts(converted.value, images)

  /* Embedded images: read each distinct image once with the model. */
  const unique = new Map<string, number>()
  const jobs: { hash: string; index: number; context: string }[] = []
  let imageNumber = 0
  const imageResults = new Map<string, { blocks: BlockDraft[]; gaps: GapDraft[] } | 'decorative'>()

  for (const d of drafts) {
    if (d.imageIndex === undefined) continue
    imageNumber += 1
    const image = images[d.imageIndex]
    const label = `Image ${imageNumber}${d.context ? ` (after "${d.context.slice(-70).trim()}")` : ''}`
    if (unique.has(image.hash)) continue
    unique.set(image.hash, imageNumber)
    if (image.buffer.length < MIN_IMAGE_BYTES) {
      imageResults.set(image.hash, 'decorative')
    } else if (!IMAGE_TYPES.has(image.contentType)) {
      imageResults.set(image.hash, {
        blocks: [],
        gaps: [
          {
            page: null,
            kind: 'image_unreadable',
            location: label,
            description: `This image is in a format that cannot be read (${image.contentType}). Any text or figures in it were not extracted.`,
          },
        ],
      })
    } else if (jobs.length >= MAX_IMAGES) {
      imageResults.set(image.hash, {
        blocks: [],
        gaps: [{ page: null, kind: 'not_processed', location: label, description: `This document has more than ${MAX_IMAGES} images; this one was not read.` }],
      })
    } else {
      jobs.push({ hash: image.hash, index: d.imageIndex, context: d.context ?? '' })
    }
  }

  let imagesDone = 0
  const reportRead = () => onProgress?.({ stage: 'reading', unit: 'image', done: imagesDone, total: jobs.length })
  reportRead()

  await mapLimit(jobs, IMAGE_CONCURRENCY, async (job) => {
    const label = `Image ${unique.get(job.hash)}${job.context ? ` (after "${job.context.slice(-70).trim()}")` : ''}`
    if (Date.now() > deadline) {
      imageResults.set(job.hash, {
        blocks: [],
        gaps: [{ page: null, kind: 'not_processed', location: label, description: 'Ran out of time before this image could be read.' }],
      })
      return
    }
    try {
      const image = images[job.index]
      const [page] = await readPages({ data: new Uint8Array(image.buffer), mediaType: image.contentType }, { pageCount: 1, context: job.context })
      if (!page || (!page.blocks.length && !page.gaps.length)) {
        imageResults.set(job.hash, 'decorative')
        return
      }
      imageResults.set(job.hash, {
        blocks: page.blocks.map((b) => ({
          page: null,
          kind: b.kind,
          markdown: b.markdown,
          confidence: b.confidence,
          source: 'ai_vision' as const,
          verification: b.kind === 'figure' ? ('image_described' as const) : ('ai_read_unverified' as const),
          mismatchDetail: null,
          lineStart: null,
          lineEnd: null,
          note: `Read by AI from ${label}`,
        })),
        gaps: page.gaps.map((g) => ({ page: null, kind: g.kind, location: label, description: g.description })),
      })
    } catch (error) {
      console.error('[extract] image failed', error instanceof Error ? error.message : error)
      imageResults.set(job.hash, {
        blocks: [],
        gaps: [{ page: null, kind: 'image_unreadable', location: label, description: 'The AI could not read this image. Any text or figures in it were not extracted.' }],
      })
    }
    imagesDone += 1
    reportRead()
  })

  const seenImage = new Set<string>()
  drafts = drafts.flatMap((d): BlockDraft[] => {
    if (d.imageIndex === undefined) return [d]
    const image = images[d.imageIndex]
    const result = imageResults.get(image.hash)
    if (!result || result === 'decorative') return []
    if (seenImage.has(image.hash)) {
      const first = unique.get(image.hash)
      return [
        {
          page: null,
          kind: 'figure',
          markdown: `[Image ${first} appears again here]`,
          confidence: Math.min(...result.blocks.map((b) => b.confidence), 1),
          source: 'ai_vision',
          verification: 'image_described',
          mismatchDetail: null,
          lineStart: null,
          lineEnd: null,
          note: `Same image as Image ${first}, read once.`,
        },
      ]
    }
    seenImage.add(image.hash)
    gaps.push(...result.gaps)
    return result.blocks
  })

  /* Cross-check against the file's own XML and recover anything the converter dropped. */
  const zip = await JSZip.loadAsync(bytes)
  const read = async (path: string) => (await zip.file(path)?.async('string')) ?? ''
  const names = Object.keys(zip.files)

  const referenceText = () => drafts.map((d) => d.markdown).join('\n')
  const documentXml = await read('word/document.xml')
  const reference = buildReference(referenceText())
  const recovered = new Set<string>()
  for (const paragraph of xmlParagraphs(documentXml)) {
    const key = normaliseKey(paragraph)
    if (!key || recovered.has(key)) continue
    const check = findMissing(paragraph, reference)
    if (check.total >= RECOVERY_MIN_TOKENS && check.coverage < RECOVERY_COVERAGE) {
      recovered.add(key)
      drafts.push(exact('other', paragraph, 'Found in the file but outside the main text flow, for example in a text box or shape. Its position in the document is not known.'))
    }
  }

  const headerLines: string[] = []
  const seenHeader = new Set<string>()
  for (const name of names.filter((n) => /^word\/(header|footer)\d*\.xml$/.test(n)).sort()) {
    for (const line of xmlParagraphs(await read(name))) {
      const key = normaliseKey(line)
      if (!key || seenHeader.has(key)) continue
      seenHeader.add(key)
      headerLines.push(line)
    }
  }
  if (headerLines.length) drafts.unshift(exact('header_footer', headerLines.join('\n\n'), 'Appears in the headers and footers of the pages.'))

  for (const comment of xmlParagraphs(await read('word/comments.xml'))) {
    drafts.push(exact('other', `Comment: ${comment}`, 'A reviewer comment attached to the document.'))
  }

  for (const name of names.filter((n) => /^word\/charts\/chart\d*\.xml$/.test(n)).sort()) {
    const markdown = chartToMarkdown(await read(name))
    if (markdown) drafts.push(exact('figure', markdown, 'Chart data read from the file. Its position in the document is not known.'))
    else gaps.push({ page: null, kind: 'chart_values', location: `Chart (${name.split('/').pop()})`, description: 'A chart is embedded in the document but its data could not be read.' })
  }

  for (const name of names.filter((n) => /^word\/embeddings\/[^/]+$/.test(n))) {
    gaps.push({
      page: null,
      kind: 'unsupported',
      location: `Embedded object (${name.split('/').pop()})`,
      description: 'A file is embedded inside this document (for example a spreadsheet). Its contents were not extracted.',
    })
  }

  for (const m of converted.messages) {
    if (m.type === 'warning') console.warn('[extract] docx warning:', m.message)
  }

  return { method: 'docx', blocks: drafts, gaps, pages: [], pagesTotal: null }
}
