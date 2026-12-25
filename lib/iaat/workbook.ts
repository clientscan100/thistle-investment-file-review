import 'server-only'

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import JSZip from 'jszip'
import type { FieldDef } from '@/lib/iaat/fields'
import { SECTION_TITLE } from '@/lib/iaat/fields'
import {
  basisOf,
  buildSheet,
  filledSections,
  formatSource,
  perText,
  reviewIsOutdated,
  STATUS_LABEL,
  type Basis,
  type Evidence,
  type IaatResult,
  type Review,
  type SheetItem,
} from '@/lib/iaat/types'
import { buildSummary, summarySource, type SheetSummary } from '@/lib/iaat/summary-sheet'
import { displayValue } from '@/lib/iaat/values'

/**
 * Fills a copy of Thistle's own workbook by editing its XML, so every colour, formula, drop-down and comment in the
 * template survives. Spreadsheet libraries rewrite the file and drop some of those.
 */

const TEMPLATE = path.join(process.cwd(), 'lib/iaat/template.xlsx')
const CORE_SHEET = 'xl/worksheets/sheet1.xml'
/** The "Recommendation Summary" tab. Its first row is Thistle's heading; the rows below it hold the summary. */
const SUMMARY_SHEET = 'xl/worksheets/sheet2.xml'
const SUMMARY_CHARACTERS_PER_LINE = 70
/** The template's "Template Changes" tab is only for approving the template, so its place is used for the audit trail. */
const AUDIT_SHEET = 'xl/worksheets/sheet5.xml'
const COMMENTS = 'xl/comments1.xml'
const DRAWING = 'xl/drawings/vmlDrawing1.vml'

const PRODUCT_COLUMNS = ['G', 'L', 'Q', 'V', 'AA']
const PRODUCT_COUNT_CELL = 'G177'
const PROJECT_CELL = 'G5'
const REVIEWER_CELL = 'G9'
const REVIEW_DATE_CELL = 'G10'

/** The template arrives with made-up answers ("ruth jones"). None may survive into a real case. */
const EXAMPLE_CELLS = [
  'Y7', 'Y8', 'Y14', 'Y15', 'Y19', 'G9', 'G10', 'U68', 'U69', 'U70',
  ...range('G', 18, 28), 'G38', ...range('G', 41, 55), 'G63', 'G64', ...range('G', 68, 72), ...range('G', 80, 89),
  'G95', 'G96', 'G101', 'G104', ...range('G', 121, 152), ...range('G', 180, 202), ...range('O', 17, 202),
  ...range('Y', 121, 144), 'G157', ...range('G', 160, 171), ...['L', 'Q', 'V', 'AA'].flatMap((column) => range(column, 160, 171)),
]

const STYLE = { heading: '499', header: '497', body: '498' }

const LINE_HEIGHT = 15
/** The most Excel allows. */
const MAX_ROW_HEIGHT = 409
/** Rows where text can run to several lines, with roughly how many characters fit across their merged cells. */
const LONG_TEXT_ROWS: Record<number, number> = { 68: 200, 69: 200, 70: 200, 71: 200, 72: 200, 74: 260, 85: 260, 95: 260, 125: 260, 145: 260, 152: 260, 169: 40 }
const EXPENDITURE_COMMENTS = { cell: 'G115', row: 115, charactersPerLine: 260 }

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

  /** Excel does not grow a row to fit wrapped text in merged cells, so long answers would be cut off. */
  fitRow(row: number, text: string, charactersPerLine: number) {
    const lines = text.split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(line.length / charactersPerLine)), 0)
    if (lines < 2) return
    const height = Math.min(MAX_ROW_HEIGHT, lines * LINE_HEIGHT + 2)
    this.xml = this.xml.replace(new RegExp(`<row r="${row}"[^>]*>`), (tag) =>
      tag.replace(/ (?:ht|customHeight)="[^"]*"/g, '').replace(/>$/, ` ht="${height}" customHeight="1">`),
    )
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
  else if (field.kind === 'money' || field.kind === 'count') sheet.number(ref, Number(value))
  else if (field.kind === 'percent') sheet.number(ref, Number((Number(value) / 100).toFixed(6)), percentStyle(sheet, ref))
  else sheet.text(ref, value)
}

/** Four cells in row 186 show whole percentages, which would display 0.15% as 0%. Row 187 has the right format. */
function percentStyle(sheet: SheetEditor, ref: string) {
  return /^(L|Q|V|AA)186$/.test(ref) ? sheet.style(ref.replace('186', '187')) : undefined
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

/** Null when the amounts for this period have nowhere to go, because it is not known if they are monthly or annual. */
function cellFor(field: FieldDef, basis: Basis | null): { value: string; source: string | null } | null {
  if (field.commentLabel) return { value: field.commentCell ?? EXPENDITURE_COMMENTS.cell, source: null }
  if (field.column) return { value: `${field.column.value}${field.row}`, source: field.column.source && `${field.column.source}${field.row}` }
  const right = field.section === 'firm' || field.section === 'partner' || field.section === 'retirement' || field.section === 'partner_finances'
  if (field.annualRow) {
    if (!basis) return null
    const row = basis === 'Annually' ? field.annualRow : field.row
    return right ? { value: `Y${row}`, source: `AG${row}` } : { value: `G${row}`, source: `Q${row}` }
  }
  return right ? { value: `Y${field.row}`, source: `AG${field.row}` } : { value: `G${field.row}`, source: `Q${field.row}` }
}

/* ---------- Cell notes ---------- */

/** Values the documents give for other dates are not conflicts, so they are noted whether or not the answer needs a decision. */
function noteFor(item: SheetItem): string | null {
  const decision = decisionNote(item)
  const dates = item.answer?.otherDates ?? []
  if (!dates.length) return decision
  return [...(decision ? [decision] : ['FileTrace: Fact Find value used']), ...dates.map((d) => `Also recorded: ${d}`)].join('\n')
}

function decisionNote(item: SheetItem): string | null {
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
  // A cell can only hold one note.
  const byCell = new Map<string, string[]>()
  for (const n of notes) byCell.set(n.ref, [...(byCell.get(n.ref) ?? []), n.text])
  const taken = new Set([...comments.matchAll(/<comment ref="([A-Z]+\d+)"/g)].map((m) => m[1]))
  const fresh = [...byCell].filter(([ref]) => !taken.has(ref)).map(([ref, texts]) => ({ ref, text: texts.join('\n\n') }))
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

function decidedBy(review: Review | null): string {
  if (!review) return 'Not checked'
  const decidedAt = new Date(review.reviewedAt).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'short', timeStyle: 'short' })
  return `${review.reviewer ?? 'Former user'}, ${decidedAt}${review.decision === 'accepted' ? ' (accepted)' : ' (changed)'}`
}

function auditRow(section: string, item: SheetItem): string[] {
  const { answer, review, field } = item
  const best = answer?.candidates[0]
  const show = (v: string | null) => displayValue(field, v)
  return [
    section,
    field.label,
    show(item.value),
    decidedBy(review),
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

/* ---------- The Recommendation Summary tab ---------- */

type SummaryRow = { heading: boolean; text: string }

function summaryRows(state: SheetSummary): SummaryRow[] {
  const { summary, review } = state
  // Words the auditor typed have no sources; the sentences the AI wrote carry theirs.
  if (review?.decision === 'changed') return state.lines.map((l) => ({ heading: l.kind === 'heading', text: l.kind === 'heading' ? l.text : `• ${l.text}` }))
  if (summary?.status === 'found') {
    return state.lines.map((l) => {
      if (l.kind === 'heading') return { heading: true, text: l.text }
      const source = summarySource(l.evidence)
      return { heading: false, text: `• ${l.text}${source ? ` (${source})` : ''}` }
    })
  }
  return [{ heading: false, text: summary?.reason ?? 'The summary was not written. Fill the sheet in again to add it.' }]
}

/** Keeps Thistle's heading in row 2 and writes the summary below it, one row for each sentence so no row grows past what Excel can show. */
function summarySheet(xml: string, state: SheetSummary): string {
  const rows = summaryRows(state)
  const body = rows
    .map((row, i) => {
      const r = 3 + i
      const lines = row.text.split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(line.length / SUMMARY_CHARACTERS_PER_LINE)), 0)
      const height = Math.min(MAX_ROW_HEIGHT, lines * LINE_HEIGHT + 2)
      return `<row r="${r}" ht="${height}" customHeight="1">${textCell(`B${r}`, row.heading ? STYLE.heading : STYLE.body, row.text)}</row>`
    })
    .join('')
  return xml
    .replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="B2:B${2 + rows.length}"/>`)
    .replace(/<row r="3"[\s\S]*?(?=<\/sheetData>)/, () => body)
}

function summaryAuditRows(state: SheetSummary): string[][] {
  const { summary, review } = state
  if (!summary) return []
  const section = 'Recommendation summary'
  const decided = decidedBy(review)
  if (review?.decision === 'changed') return [[section, 'Summary', review.value ?? '', decided, summary.status === 'found' ? 'Written by AI' : 'Not found', state.found ?? '', '', '', '', '']]
  if (summary.status !== 'found') return [[section, 'Summary', '', decided, 'Not found', '', '', '', '', [summary.reason, ...summary.warnings].filter(Boolean).join('\n')]]
  let heading = 'Summary'
  let first = true
  return state.lines.flatMap((l) => {
    if (l.kind === 'heading') {
      heading = l.text
      return []
    }
    const warnings = first ? summary.warnings.join('\n') : ''
    first = false
    return [[section, heading, l.text, decided, 'Written by AI', '', summarySource(l.evidence), l.evidence.map((e) => `"${e.quote}"`).join('\n'), '', warnings]]
  })
}

/* ---------- Putting it together ---------- */

export type WorkbookInput = {
  result: IaatResult
  reviews: Review[]
  caseRef: string
  /** Cases outside a project have no project reference, so the case reference stands in for it. */
  projectRef: string | null
  filledAt: string
  /** The person downloading the sheet and the day they did so, for the "Reviewer" and "Date of review" cells. */
  reviewer: string | null
  reviewedOn: string
}

export async function buildWorkbook({ result, reviews, caseRef, projectRef, filledAt, reviewer, reviewedOn }: WorkbookInput): Promise<Buffer> {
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
  sheet.text(PROJECT_CELL, projectRef ?? caseRef)
  if (reviewer) sheet.text(REVIEWER_CELL, reviewer)
  sheet.text(REVIEW_DATE_CELL, reviewedOn)

  const comments = new Map<string, string[]>()
  const commentHeadings = new Map<string, string>()
  // Text already written to a cell that comments are added to, such as the objectives' additional comments.
  const writtenText = new Map<string, string>()
  // An objective shares its page reference with its amount and date.
  const caseSources = new Map<string, Set<string>>()
  for (const item of caseItems) {
    const { field } = item
    const basis = field.period ? basisOf(caseItems, field.period) : null
    const cell = cellFor(field, basis)
    audit.push(auditRow(SECTION_TITLE[field.section], item))
    if (!cell) {
      if (item.value !== null) {
        const basisCell = field.section === 'retirement' ? 'Y104' : 'G104'
        notes.push({ ref: basisCell, text: `FileTrace: ${field.label} of ${displayValue(field, item.value)} is not in the sheet, because this question is blank.` })
      }
      continue
    }
    const source = shortSource(item)
    if (field.commentLabel) {
      if (item.value !== null) {
        const line = `${field.commentLabel}: ${displayValue(field, item.value)}${field.period ? perText(basis) : ''}${source ? ` (${source})` : ''}`
        comments.set(cell.value, [...(comments.get(cell.value) ?? []), line])
        if (field.commentHeading) commentHeadings.set(cell.value, field.commentHeading)
      }
    } else {
      writeValue(sheet, cell.value, item)
      if (item.value !== null && field.kind === 'text') writtenText.set(cell.value, item.value)
      if (item.value !== null && LONG_TEXT_ROWS[field.row] && field.kind === 'text') sheet.fitRow(field.row, item.value, LONG_TEXT_ROWS[field.row])
      if (source && cell.source) caseSources.set(cell.source, new Set([...(caseSources.get(cell.source) ?? []), ...source.split('; ')]))
    }
    const note = noteFor(item)
    if (note) notes.push({ ref: cell.value, text: field.commentLabel ? `${field.commentLabel}\n${note}` : note })
  }
  for (const [ref, sources] of caseSources) sheet.text(ref, [...sources].join('; '))
  for (const [cell, lines] of comments) {
    const heading = commentHeadings.get(cell)
    const body = (heading ? [heading, ...lines] : lines).join('\n')
    const existing = writtenText.get(cell)
    const text = existing ? `${existing}\n\n${body}` : body
    sheet.text(cell, text)
    sheet.fitRow(Number(cell.replace(/\D/g, '')), text, EXPENDITURE_COMMENTS.charactersPerLine)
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

  const summaryState = buildSummary(result, reviews)
  audit.push(...summaryAuditRows(summaryState))

  const withNotes = addNotes(await read(COMMENTS), await read(DRAWING), notes)
  const left = [...caseItems, ...products.flatMap((p) => p.items)].filter((i) => i.needsDecision).length + (summaryState.needsDecision ? 1 : 0)
  const summary = [
    `Filled from ${result.documents.map((d) => `${d.label} (${d.name})`).join(', ')}.`,
    `Documents read ${filledAt}. ${left === 0 ? 'Nothing is waiting for a decision.' : `${left} ${left === 1 ? 'answer is' : 'answers are'} still waiting for a decision.`}`,
    `Sections filled: ${[...filledSections(result).map((s) => SECTION_TITLE[s]), SECTION_TITLE.product, ...(summaryState.lines.length ? ['Recommendation Summary tab'] : [])].join(', ')}. The other sections are blank.`,
  ]
  const tooMany = [...result.extraProducts, ...products.slice(PRODUCT_COLUMNS.length).map((p) => p.name)]
  if (tooMany.length) summary.push(`The sheet has room for five products. Not included: ${tooMany.join(', ')}.`)

  const workbook = (await read('xl/workbook.xml')).replace('name="Template Changes"', 'name="Audit Trail"')
  zip.file(CORE_SHEET, sheet.xml)
  zip.file(SUMMARY_SHEET, summarySheet(await read(SUMMARY_SHEET), summaryState))
  zip.file(COMMENTS, withNotes.comments)
  zip.file(DRAWING, withNotes.drawing)
  zip.file(AUDIT_SHEET, auditSheet(`Audit trail for case ${caseRef}`, summary, audit))
  zip.file('xl/workbook.xml', workbook)
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
}
