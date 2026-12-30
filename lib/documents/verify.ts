/**
 * Deterministic checks that do not rely on the model's opinion of itself.
 *
 * Words and numbers are compared in both directions against a trusted source of
 * text (a PDF's own text layer, or a Word file's XML):
 *  - precision: are the words and numbers we extracted actually in the source?
 *  - recall: is anything in the source missing from what we extracted?
 */

function normalise(text: string) {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

/** Letters and digits only, so words split by odd spacing in a PDF still match. */
export function squash(text: string) {
  return normalise(text).replace(/[^a-z0-9]/g, '')
}

export type Tokens = {
  numbers: string[]
  words: string[]
}

const NUMBER = /\d[\d,]*(?:\.\d+)?/g
const WORD = /[a-z]{4,}/g

export function tokenize(text: string): Tokens {
  const n = normalise(text)
  const numbers = (n.match(NUMBER) ?? []).map((v) => v.replace(/,/g, '').replace(/\.$/, '')).filter((v) => v.replace('.', '').length >= 2)
  const words = n.match(WORD) ?? []
  return { numbers, words }
}

export type Reference = {
  numbers: Set<string>
  squashed: string
  tokenCount: number
}

export function buildReference(text: string): Reference {
  const t = tokenize(text)
  return { numbers: new Set(t.numbers), squashed: squash(text), tokenCount: t.numbers.length + t.words.length }
}

/** Minimum tokens in a trusted source before a check means anything. */
export const MIN_REFERENCE_TOKENS = 15

const MIN_TOKENS_TO_COMPARE = 3

/** False when a passage has too few words and numbers for a comparison to mean anything. */
export function hasEnoughToCompare(text: string) {
  const t = tokenize(text)
  return t.numbers.length + t.words.length >= MIN_TOKENS_TO_COMPARE
}

/** Share of this text's words and numbers found in the reference. Null when there is too little to judge. */
export function supportRatio(text: string, reference: Reference): number | null {
  const t = tokenize(text)
  const total = t.numbers.length + t.words.length
  if (total < MIN_TOKENS_TO_COMPARE) return null
  let supported = 0
  for (const n of t.numbers) if (reference.numbers.has(n)) supported += 1
  for (const w of t.words) if (reference.squashed.includes(w)) supported += 1
  return supported / total
}

export type MissingReport = {
  missing: string[]
  total: number
  /** Share of the reference found in the extraction, 0 to 1. */
  coverage: number
}

/** Words and numbers present in the trusted source but absent from the extraction. */
export function findMissing(source: string, extraction: Reference): MissingReport {
  const t = tokenize(source)
  const total = t.numbers.length + t.words.length
  const missing = new Set<string>()
  for (const n of t.numbers) if (!extraction.numbers.has(n)) missing.add(n)
  for (const w of t.words) if (!extraction.squashed.includes(w)) missing.add(w)
  const missingCount = [...t.numbers.filter((n) => missing.has(n)), ...t.words.filter((w) => missing.has(w))].length
  return {
    missing: [...missing],
    total,
    coverage: total > 0 ? 1 - missingCount / total : 1,
  }
}

/** Lower case with every space removed, so a value matches even where the PDF splits or joins it differently. */
function compact(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/\s+/g, '')
}

/**
 * Splits at spaces and straight after a hyphen. A PDF can wrap "CA-551203" as "CA-" on one line
 * and "551203" on the next, and the page's lines run across the whole table row, so the halves
 * are not next to each other in the page text.
 */
function cellWords(cell: string) {
  return cell.split(/\s+|(?<=-)/).map(compact).filter(Boolean)
}

/**
 * Table cells that do not appear verbatim in the page's own text.
 * A cell that wraps over several lines is accepted when every word of it is in the table's own lines.
 */
export function findMissingCells(rows: string[][], page: string, section: string): string[] {
  const pageCompact = compact(page)
  const sectionCompact = compact(section)
  const missing: string[] = []
  for (const row of rows) {
    for (const cell of row) {
      const value = compact(cell)
      if (!value || pageCompact.includes(value)) continue
      const words = cellWords(cell)
      if (words.length > 1 && words.every((w) => sectionCompact.includes(w))) continue
      missing.push(cell.trim())
    }
  }
  return missing
}

const MASKED = /\*{4,}|x{6,}|█{3,}|\[\s*redacted\s*\]|\[\s*removed\s*\]/gi
const UNCLEAR = /\[\s*(?:illegible|unclear)[^\]]*\]/gi

function snippet(text: string, index: number, length: number) {
  const start = Math.max(0, index - 40)
  const end = Math.min(text.length, index + length + 40)
  return `${start > 0 ? '…' : ''}${text.slice(start, end).replace(/\s+/g, ' ').trim()}${end < text.length ? '…' : ''}`
}

/** Text the source itself has hidden (for example "LV= ********"). */
export function findMasked(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(MASKED)) out.push(snippet(text, m.index ?? 0, m[0].length))
  return out
}

/** Places the model flagged as unreadable or uncertain. */
export function findUnclear(text: string): { marker: string; context: string }[] {
  const out: { marker: string; context: string }[] = []
  for (const m of text.matchAll(UNCLEAR)) out.push({ marker: m[0], context: snippet(text, m.index ?? 0, m[0].length) })
  return out
}
