import 'server-only'

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import JSZip from 'jszip'
import type { FieldDef } from '@/lib/iaat/fields'
import { SECTION_TITLE } from '@/lib/iaat/fields'
import {
  buildSheet,
  formatSource,
  reviewIsOutdated,
  STATUS_LABEL,
  type Evidence,
  type IaatResult,
  type Review,
  type SheetItem,
} from '@/lib/iaat/types'
import { displayValue } from '@/lib/iaat/values'

/**
 * Fills a copy of Thistle's own workbook by editing its XML, so every colour, formula, drop-down and comment in the
 * template survives. Spreadsheet libraries rewrite the file and drop some of those.
 */

const TEMPLATE = path.join(process.cwd(), 'lib/iaat/template.xlsx')
const CORE_SHEET = 'xl/worksheets/sheet1.xml'
/** The template's "Template Changes" tab is only for approving the template, so its place is used for the audit trail. */
const AUDIT_SHEET = 'xl/worksheets/sheet5.xml'
const COMMENTS = 'xl/comments1.xml'
const DRAWING = 'xl/drawings/vmlDrawing1.vml'

const PRODUCT_COLUMNS = ['G', 'L', 'Q', 'V', 'AA']
const PRODUCT_COUNT_CELL = 'G176'
const PROJECT_CELL = 'G5'

/** The template arrives with made-up answers ("ruth jones"). None may survive into a real case. */
const EXAMPLE_CELLS = [
  'Y7', 'Y8', 'Y14', 'Y15', 'Y19', 'G9', 'G10', 'U67', 'U68', 'U69',
  ...range('G', 18, 27), 'G37', ...range('G', 40, 54), 'G62', 'G63', ...range('G', 67, 71), ...range('G', 79, 88),
  'G94', 'G95', 'G100', 'G103', ...range('G', 120, 151), ...range('G', 179, 201), ...range('O', 17, 201),
]

const STYLE = { heading: '499', header: '497', body: '498' }

function range(column: string, from: number, to: number) {
  return Array.from({ length: to - from + 1 }, (_, i) => `${column}${from + i}`)
}

function escapeXml(text: string) {
  return text
    // Characters XML does not allow would make Excel report the file as damaged.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const textCell = (ref: string, style: string, text: string) =>
  `<c r="${ref}"${style ? ` s="${style}"` : ''} t="inlineStr"><is><t xml:space="preserve">${escapeXml(text)}</t></is></c>`

function splitRef(ref: string) {
  const m = ref.match(/^([A-Z]+)(\d+)$/)!
  const column = [...m[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0)
  return { column, row: Number(m[2]) }
}

const DAY_MS = 86_400_000
const excelDate = (iso: string) => Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / DAY_MS)

/* ---------- The Core Extraction tab ---------- */

class SheetEditor {
  constructor(public xml: string) {}

  private find(ref: string) {
    const match = this.xml.match(new RegExp(`<c r="${ref}"([^>]*?)(?:/>|>([\\s\\S]*?)</c>)`))
    if (!match) throw new Error(`Cell ${ref} is missing from the IAAT template`)
    return { full: match[0], style: match[1].match(/ s="(\d+)"/)?.[1] ?? '', body: match[2] ?? '' }
  }

  style(ref: string) {
    return this.find(ref).style
  }

  clear(ref: string) {
    const match = this.xml.match(new RegExp(`<c r="${ref}"[^>]*?(?:/>|>[\\s\\S]*?</c>)`))
    if (!match || match[0].includes('<f>') || match[0].includes('<f ')) return
    this.xml = this.xml.replace(match[0], `<c r="${ref}" s="${this.style(ref)}"/>`)
  }

  text(ref: string, text: string) {
    const cell = this.find(ref)
    this.xml = this.xml.replace(cell.full, () => textCell(ref, cell.style, text))
  }

  number(ref: string, value: number, style?: string) {
    const cell = this.find(ref)
    this.xml = this.xml.replace(cell.full, `<c r="${ref}" s="${style ?? cell.style}"><v>${value}</v></c>`)
  }

  /** Saved results belong to the example answers. Excel recalculates every formula when the file opens. */
  dropSavedResults() {
    this.xml = this.xml.replace(/(<c r="[A-Z]+\d+"[^>]*?) t="(?:str|e|b)"([^>]*>(?=<f))/g, '$1$2').replace(/(<\/f>|<f[^>]*\/>)<v>[^<]*<\/v>/g, '$1')
  }
}

function writeValue(sheet: SheetEditor, ref: string, item: SheetItem) {
  const { field, value } = item
  if (value === null) return
  if (field.kind === 'date') sheet.number(ref, excelDate(value))
  else if (field.kind === 'money') sheet.number(ref, Number(value))
  else if (field.kind === 'percent') sheet.number(ref, Number((Number(value) / 100).toFixed(6)), percentStyle(sheet, ref))
  else sheet.text(ref, value)
}

/** Four cells in row 185 show whole percentages, which would display 0.15% as 0%. Row 186 has the right format. */
function percentStyle(sheet: SheetEditor, ref: string) {
  return /^(L|Q|V|AA)185$/.test(ref) ? sheet.style(ref.replace('185', '186')) : undefined
}

function valueEvidence(item: SheetItem): Evidence[] {
  if (item.value === null) return []
  return item.answer?.candidates.find((c) => c.value === item.value)?.evidence ?? []
}

function shortSource(item: SheetItem): string {
  const pages = [...new Set(valueEvidence(item).map((e) => `${e.source}${e.page === null ? '' : `, p${e.page}`}`))]
  if (pages.length) return pages.slice(0, 2).join('; ')
  return item.review && item.value !== null ? 'Entered by reviewer' : ''
}

function cellFor(field: FieldDef): { value: string; source: string } {
  const right = field.section === 'firm' || field.section === 'partner'
  return right ? { value: `Y${field.row}`, source: `AG${field.row}` } : { value: `G${field.row}`, source: `Q${field.row}` }
}

/* ---------- Cell notes ---------- */

function noteFor(item: SheetItem): string | null {
  const { answer, review, field } = item
  if (review && !item.needsDecision) return null
  if (!item.needsDecision) return null
  const lines = [`FileTrace: ${review ? 'decision needs another look' : answer ? STATUS_LABEL[answer.status] : 'Not found'}`]
  if (review && reviewIsOutdated(review, answer)) lines.push('The documents now give a different answer from when this was decided.')
  if (answer?.reason) lines.push(answer.reason)
  if (answer && answer.candidates.length > 1) {
    for (const c of answer.candidates) lines.push(`${displayValue(field, c.value)}: ${[...new Set(c.evidence.map(formatSource))].join('; ')}`)
  }
  lines.push(...(answer?.warnings ?? []))
  return lines.join('\n')
}

function addNotes(comments: string, drawing: string, notes: { ref: string; text: string }[]) {
  const taken = new Set([...comments.matchAll(/<comment ref="([A-Z]+\d+)"/g)].map((m) => m[1]))
  const fresh = notes.filter((n) => !taken.has(n.ref))
  if (!fresh.length) return { comments, drawing }

  const authorId = (comments.match(/<author>/g) ?? []).length
  const existing = [...comments.matchAll(/<comment [\s\S]*?<\/comment>/g)].map((m) => ({ ref: m[0].match(/ref="([A-Z]+\d+)"/)![1], xml: m[0] }))
  const added = fresh.map((n) => ({
    ref: n.ref,
    xml: `<comment ref="${n.ref}" authorId="${authorId}" shapeId="0"><text><t xml:space="preserve">${escapeXml(n.text)}</t></text></comment>`,
  }))
  const list = [...existing, ...added].sort((a, b) => {
    const [x, y] = [splitRef(a.ref), splitRef(b.ref)]
    return x.row - y.row || x.column - y.column
  })
  const shapes = fresh.map((n, i) => {
    const { column, row } = splitRef(n.ref)
    const lines = n.text.split('\n').reduce((sum, line) => sum + Math.ceil(line.length / 45) || 1, 0)
    return `<v:shape id="_x0000_s${1200 + i}" type="#_x0000_t202" style='position:absolute;visibility:hidden' fillcolor="#fef3c7" o:insetmode="auto"><v:fill color2="#fef3c7"/><v:path o:connecttype="none"/><v:textbox style='mso-direction-alt:auto'><div style='text-align:left'></div></v:textbox><x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/><x:Anchor>${column}, 12, ${row - 1}, 4, ${column + 5}, 12, ${row + Math.max(4, lines + 1)}, 4</x:Anchor><x:AutoFill>False</x:AutoFill><x:Row>${row - 1}</x:Row><x:Column>${column - 1}</x:Column></x:ClientData></v:shape>`
  })
  return {
    comments: comments
      .replace('</authors>', '<author>FileTrace</author></authors>')
      .replace(/<commentList>[\s\S]*<\/commentList>/, () => `<commentList>${list.map((c) => c.xml).join('')}</commentList>`),
    drawing: drawing.replace(/<\/xml>\s*$/, () => `${shapes.join('')}</xml>`),
  }
}

/* ---------- The Audit Trail tab ---------- */

const AUDIT_COLUMNS: { title: string; width: number }[] = [
  { title: 'Section', width: 24 },
  { title: 'Question', width: 38 },
  { title: 'Answer in the sheet', width: 34 },
  { title: 'Decided by', width: 26 },
  { title: 'Status when found', width: 18 },
  { title: 'Answer found', width: 34 },
  { title: 'Source', width: 34 },
  { title: 'Quote', width: 64 },
  { title: 'Other answers found', width: 48 },
  { title: 'Reason and warnings', width: 60 },
]

const columnLetter = (i: number) => String.fromCharCode(65 + i)

function auditRow(section: string, item: SheetItem): string[] {
  const { answer, review, field } = item
  const best = answer?.candidates[0]
  const show = (v: string | null) => displayValue(field, v)
  const decidedAt = review ? new Date(review.reviewedAt).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'short', timeStyle: 'short' }) : ''
  return [
    section,
    field.label,
    show(item.value),
    review ? `${review.reviewer ?? 'Former user'}, ${decidedAt}${review.decision === 'accepted' ? ' (accepted)' : ' (changed)'}` : 'Not checked',
    answer ? STATUS_LABEL[answer.status] : '',
    show(answer?.value ?? null),
    best ? best.evidence.map((e) => `${formatSource(e)}${e.heading ? `, under "${e.heading}"` : ''}`).join('\n') : '',
    best ? best.evidence.map((e) => `"${e.quote}"`).join('\n') : '',
    (answer?.candidates.slice(1) ?? []).map((c) => `${show(c.value)} (${[...new Set(c.evidence.map(formatSource))].join('; ')})`).join('\n'),
    [answer?.reason, best?.note, ...(answer?.warnings ?? []), item.review && item.needsDecision ? 'The answer found has changed since this was decided.' : null]
      .filter(Boolean)
      .join('\n'),
  ]
}

function auditSheet(title: string, notes: string[], rows: string[][]): string {
  const out: string[] = []
  let r = 1
  const push = (cells: string[], style: string) => {
    out.push(`<row r="${r}">${cells.map((text, i) => (text ? textCell(`${columnLetter(i)}${r}`, style, text) : '')).join('')}</row>`)
    r += 1
  }
  push([title], STYLE.heading)
  for (const n of notes) push([n], '')
  r += 1
  const headerRow = r
  push(AUDIT_COLUMNS.map((c) => c.title), STYLE.header)
  for (const row of rows) push(row, STYLE.body)
  const last = columnLetter(AUDIT_COLUMNS.length - 1)
  const cols = AUDIT_COLUMNS.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`).join('')
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="${headerRow}" topLeftCell="A${headerRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="14.5"/><cols>${cols}</cols><sheetData>${out.join('')}</sheetData><autoFilter ref="A${headerRow}:${last}${Math.max(headerRow, r - 1)}"/></worksheet>`
}

/* ---------- Putting it together ---------- */

export type WorkbookInput = {
  result: IaatResult
  reviews: Review[]
  caseRef: string
  projectRef: string | null
  filledAt: string
}

export async function buildWorkbook({ result, reviews, caseRef, projectRef, filledAt }: WorkbookInput): Promise<Buffer> {
  const zip = await JSZip.loadAsync(await readFile(TEMPLATE))
  const read = async (name: string) => {
    const file = zip.file(name)
    if (!file) throw new Error(`${name} is missing from the IAAT template`)
    return file.async('string')
  }

  const sheet = new SheetEditor(await read(CORE_SHEET))
  const { caseItems, products } = buildSheet(result, reviews)
  const notes: { ref: string; text: string }[] = []
  const audit: string[][] = []

  EXAMPLE_CELLS.forEach((ref) => sheet.clear(ref))
  if (projectRef) sheet.text(PROJECT_CELL, projectRef)

  for (const item of caseItems) {
    const cell = cellFor(item.field)
    writeValue(sheet, cell.value, item)
    const source = shortSource(item)
    if (source) sheet.text(cell.source, source)
    const note = noteFor(item)
    if (note) notes.push({ ref: cell.value, text: note })
    audit.push(auditRow(SECTION_TITLE[item.field.section], item))
  }

  const inSheet = products.slice(0, PRODUCT_COLUMNS.length)
  if (inSheet.length) sheet.number(PRODUCT_COUNT_CELL, inSheet.length)
  // The template has one page reference cell per row for all five products, so each source says which product it is for.
  const rowSources = new Map<number, string[]>()
  inSheet.forEach((product, i) => {
    for (const item of product.items) {
      const ref = `${PRODUCT_COLUMNS[i]}${item.field.row}`
      writeValue(sheet, ref, item)
      const source = shortSource(item)
      if (source) rowSources.set(item.field.row, [...(rowSources.get(item.field.row) ?? []), inSheet.length > 1 ? `${i + 1}: ${source}` : source])
      const note = noteFor(item)
      if (note) notes.push({ ref, text: note })
      audit.push(auditRow(`Product ${i + 1}: ${product.name}`, item))
    }
  })
  for (const [row, sources] of rowSources) sheet.text(`AG${row}`, sources.join('; '))
  sheet.dropSavedResults()

  const withNotes = addNotes(await read(COMMENTS), await read(DRAWING), notes)
  const left = [...caseItems, ...products.flatMap((p) => p.items)].filter((i) => i.needsDecision).length
  const summary = [
    `Filled from ${result.documents.map((d) => `${d.label} (${d.name})`).join(', ')}.`,
    `Documents read ${filledAt}. ${left === 0 ? 'Nothing is waiting for a decision.' : `${left} ${left === 1 ? 'answer is' : 'answers are'} still waiting for a decision.`}`,
    'Sections filled: firm and adviser, advice details, 1 (client facts) and 8 (recommended products). The other sections are blank.',
  ]
  const tooMany = [...result.extraProducts, ...products.slice(PRODUCT_COLUMNS.length).map((p) => p.name)]
  if (tooMany.length) summary.push(`The sheet has room for five products. Not included: ${tooMany.join(', ')}.`)

  const workbook = (await read('xl/workbook.xml')).replace('name="Template Changes"', 'name="Audit Trail"')
  zip.file(CORE_SHEET, sheet.xml)
  zip.file(COMMENTS, withNotes.comments)
  zip.file(DRAWING, withNotes.drawing)
  zip.file(AUDIT_SHEET, auditSheet(`Audit trail for case ${caseRef}`, summary, audit))
  zip.file('xl/workbook.xml', workbook)
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
}
