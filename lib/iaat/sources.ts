import 'server-only'

import JSZip from 'jszip'
import type { DocumentType } from '@/lib/iaat/document-types'
import type { Evidence } from '@/lib/iaat/types'
import type { ExtractionReport } from '@/lib/documents/report'
import { squash } from '@/lib/documents/verify'
import { findParts, quoteParts } from '@/lib/iaat/quotes'

type Page = { page: number | null; text: string; squashed: string }

export type SourceDocument = {
  /** Short name used when talking to the AI. */
  ref: string
  id: string
  name: string
  type: DocumentType
  label: string
  readAt: string | null
  pages: Page[]
  layout: WordLayout | null
  /** Parts of the document nobody could read. Hidden (redacted) text is not counted. */
  hasUnreadableParts: boolean
}

const PAGE_HEADING = /^## Page (\d+)$/gm
const UNREAD_KINDS = new Set(['not_processed', 'illegible', 'image_unreadable'])
const REDACTION = /redact|mask|black/i

const toPage = (page: number | null, text: string): Page => ({ page, text: text.trim(), squashed: squash(text) })

function splitPages(content: string): Page[] {
  const marks = [...content.matchAll(PAGE_HEADING)]
  if (!marks.length) return [toPage(null, content)]
  return marks.map((m, i) => toPage(Number(m[1]), content.slice(m.index + m[0].length, marks[i + 1]?.index)))
}

function hasUnreadableParts(content: string, report: ExtractionReport | null): boolean {
  if (report) return report.gaps.some((g) => UNREAD_KINDS.has(g.kind) && !REDACTION.test(g.description))
  return [...content.matchAll(/\[illegible[^\]]*\]/gi)].some((m) => !REDACTION.test(m[0]))
}

/* ---------- Page numbers for Word files ---------- */

type WordLayout = { squashed: string; marks: { at: number; page: number; heading: string | null }[] }

const XML_ENTITY: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" }

/**
 * Reads the page breaks Word stored when the file was last saved. They match what the author saw, but can shift by a
 * page on another computer, which is why these pages are shown as approximate.
 */
export async function readWordLayout(bytes: Uint8Array): Promise<WordLayout | null> {
  const zip = await JSZip.loadAsync(bytes)
  const xml = await zip.file('word/document.xml')?.async('string')
  if (!xml || !xml.includes('lastRenderedPageBreak')) return null

  const marks: WordLayout['marks'] = []
  let squashed = ''
  let page = 1
  let heading: string | null = null
  for (const [paragraph] of xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)) {
    const isHeading = /<w:pStyle w:val="Heading\d/i.test(paragraph)
    let headingText = ''
    for (const m of paragraph.matchAll(/<w:lastRenderedPageBreak\/>|<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)) {
      if (m[1] === undefined) {
        page += 1
        continue
      }
      const text = m[1].replace(/&(?:amp|lt|gt|quot|apos);/g, (e) => XML_ENTITY[e])
      if (isHeading) headingText += text
      marks.push({ at: squashed.length, page, heading })
      squashed += squash(text)
    }
    if (headingText.trim()) heading = headingText.trim()
  }
  return { squashed, marks }
}

function placeInWord(layout: WordLayout | null, parts: string[]) {
  const ranges = layout && findParts(layout.squashed, parts)
  if (!ranges) return null
  const [at] = ranges[0]
  const mark = layout.marks.findLast((m) => m.at <= at)
  return mark ? { page: mark.page, heading: mark.heading } : null
}

/* ---------- Loading ---------- */

export type StoredDocument = {
  id: string
  name: string
  type: DocumentType
  label: string
  readAt: string | null
  content: string
  report: ExtractionReport | null
  wordFile: Uint8Array | null
}

export async function prepareDocuments(stored: StoredDocument[]): Promise<SourceDocument[]> {
  return Promise.all(
    stored.map(async (d, i) => ({
      ref: `D${i + 1}`,
      id: d.id,
      name: d.name,
      type: d.type,
      label: d.label,
      readAt: d.readAt,
      pages: splitPages(d.content),
      layout: d.wordFile ? await readWordLayout(d.wordFile) : null,
      hasUnreadableParts: hasUnreadableParts(d.content, d.report),
    })),
  )
}

export function documentsForPrompt(documents: SourceDocument[]): string {
  return documents
    .map((d) => {
      const pages = d.pages.map((p) => (p.page === null ? p.text : `<page number="${p.page}">\n${p.text}\n</page>`)).join('\n')
      return `<document ref="${d.ref}" type="${d.label}">\n${pages}\n</document>`
    })
    .join('\n\n')
}

/* ---------- Checking quotes ---------- */

/** Finds the quoted words in the document. Returns null when they are not there, so invented quotes never get through. */
export function locateQuote(documents: SourceDocument[], ref: string, page: number | null, quote: string): Evidence | null {
  const doc = documents.find((d) => d.ref === ref)
  if (!doc) return null
  const parts = quoteParts(quote)

  const holds = (p: Page) => findParts(p.squashed, parts) !== null
  const found = doc.pages.find((p) => p.page === page && holds(p)) ?? doc.pages.find(holds)
  if (!found) return null

  const word = found.page === null ? placeInWord(doc.layout, parts) : null
  return {
    documentId: doc.id,
    source: doc.label,
    page: found.page ?? word?.page ?? null,
    approximate: word !== null,
    heading: word?.heading ?? null,
    quote: quote.trim(),
  }
}
