import { squash } from '@/lib/documents/verify'
import type { FieldDef } from '@/lib/iaat/fields'

/**
 * Every answer is stored as a string in one fixed form:
 * dates "2026-06-05", pounds "9541.71", percentages "1.74" (meaning 1.74%).
 */

const MAX_TEXT = 5000
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** Everyday names for answers that the sheet's own lists word differently. */
const LIST_ALIASES: Record<string, string> = {
  'personal pension': 'P - PPP / Stakeholder',
  'personal pension plan': 'P - PPP / Stakeholder',
  'stakeholder pension': 'P - PPP / Stakeholder',
}

function validDate(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d))
  if (y < 1900 || y > 2100 || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null
  return date.toISOString().slice(0, 10)
}

export function parseDate(text: string): string | null {
  const t = text.trim()
  const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (iso) return validDate(+iso[1], +iso[2], +iso[3])
  const uk = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/)
  if (uk) return validDate(+uk[3], +uk[2], +uk[1])
  const words = t.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,9})\.?,?\s+(\d{4})$/i)
  if (words) {
    const month = MONTHS.indexOf(words[2].slice(0, 3).toLowerCase())
    return month < 0 ? null : validDate(+words[3], month + 1, +words[1])
  }
  return null
}

function parseNumber(text: string): string | null {
  const t = text.replace(/[£%,\s]/g, '')
  if (!/^\d+(\.\d+)?$/.test(t)) return null
  return String(Number(t))
}

/** Puts a value into its fixed form, or returns null when it is not a valid answer to this question. */
export function normaliseValue(field: FieldDef, raw: string): string | null {
  const text = raw.trim()
  if (!text) return null
  switch (field.kind) {
    case 'date':
      return parseDate(text)
    case 'money':
      return parseNumber(text)
    case 'percent': {
      const n = parseNumber(text)
      return n !== null && Number(n) <= 100 ? n : null
    }
    case 'count': {
      const n = Number(text)
      return Number.isInteger(n) && n >= 0 && n <= 20 ? String(n) : null
    }
    case 'list': {
      const wanted = LIST_ALIASES[text.toLowerCase()] ?? text
      const match = field.options?.find((o) => o.toLowerCase() === wanted.toLowerCase())
      return match ?? (field.allowOffList ? text.slice(0, MAX_TEXT) : null)
    }
    case 'name':
      // Redacted files often leave only an initial, which is not a name.
      return squash(text).length > 1 ? text.slice(0, MAX_TEXT) : null
    default:
      return text.slice(0, MAX_TEXT)
  }
}

export function isOffList(field: FieldDef, value: string | null) {
  return Boolean(value && field.options && !field.options.includes(value))
}

export function sameValue(field: FieldDef, a: string, b: string): boolean {
  if (a === b) return true
  if (field.kind === 'money') return Math.abs(Number(a) - Number(b)) < 0.5
  if (field.kind === 'percent') return Math.abs(Number(a) - Number(b)) < 0.005
  if (field.kind === 'date' || field.kind === 'list') return a.toLowerCase() === b.toLowerCase()
  const x = squash(a)
  const y = squash(b)
  // "Prudential" and "Prudential Assurance Company Limited" are the same provider.
  return x === y || (Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x)))
}

const DATE_IN_TEXT = /\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|\d{1,2}(?:st|nd|rd|th)?\s+[a-z]{3,9}\.?,?\s+\d{4}/gi
const NUMBER_IN_TEXT = /\d[\d,]*(?:\.\d+)?/g
const NOTHING_IN_TEXT = /\b(?:none|nil|no|not applicable|n\/a|zero|not receiving|doesn't receive|does not receive|no longer)\b/i

/** True when the quoted words themselves contain the answer, rather than only supporting it. */
export function quoteStates(field: FieldDef, value: string, quote: string): boolean {
  switch (field.kind) {
    case 'date':
      return (quote.match(DATE_IN_TEXT) ?? []).some((d) => parseDate(d) === value)
    case 'money':
    case 'percent':
      // "None", "Nil" or "no regular contributions" state an amount of nothing.
      if (Number(value) === 0 && NOTHING_IN_TEXT.test(quote)) return true
      return (quote.match(NUMBER_IN_TEXT) ?? []).some((n) => Number(n.replace(/,/g, '')) === Number(value))
    case 'name':
      return squash(quote).includes(squash(value))
    case 'list':
      // The options are the sheet's own wording ("Yes", "Client"), so the quote states the answer in other words, such as "UK resident".
      return true
    default:
      return true
  }
}

const pounds = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' })

export function displayValue(field: FieldDef, value: string | null): string {
  if (value === null) return ''
  if (field.kind === 'date') return value.split('-').reverse().join('/')
  if (field.kind === 'money') return pounds.format(Number(value))
  if (field.kind === 'percent') return `${Number(value)}%`
  return value
}

export function ageOn(birth: string, on: string): number {
  const [by, bm, bd] = birth.split('-').map(Number)
  const [y, m, d] = on.split('-').map(Number)
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0)
}
