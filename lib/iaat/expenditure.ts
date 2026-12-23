import 'server-only'

import { z } from 'zod'
import { squash } from '@/lib/documents/verify'
import { ask, QuoteSchema, SECOND_READER, type AskContext } from '@/lib/iaat/ask'
import { FIELD_BY_ID, type FieldDef, type Period } from '@/lib/iaat/fields'
import { blankAnswer, sourceRank } from '@/lib/iaat/resolve'
import { locateQuote, type SourceDocument } from '@/lib/iaat/sources'
import { formatSource, perText, type Answer, type Basis, type Candidate, type Evidence } from '@/lib/iaat/types'
import { normaliseValue, quoteStates, sameValue } from '@/lib/iaat/values'

const PER_YEAR = { weekly: 52, fortnightly: 26, four_weekly: 13, monthly: 12, quarterly: 4, annually: 1 } as const
type Frequency = keyof typeof PER_YEAR
const FREQUENCIES = ['weekly', 'fortnightly', 'four_weekly', 'monthly', 'quarterly', 'annually', 'not_stated'] as const satisfies readonly (Frequency | 'not_stated')[]
const PERIODS = ['current', 'retirement'] as const
const CATEGORIES = ['basic', 'lifestyle', 'discretionary'] as const
type Category = (typeof CATEGORIES)[number]

const ExpenditureSchema = z.object({
  totals: z.array(
    z.object({
      period: z.enum(PERIODS),
      amount: z.string(),
      frequency: z.enum(FREQUENCIES),
      covers: z.enum(['everything', 'essential_and_lifestyle', 'part', 'not_stated']),
      leaves_out: z.string().nullable(),
      household: z.boolean(),
      approximate: z.boolean().optional().describe('True when the document gives the figure as "about", "around", "approximately", "roughly" or similar'),
      quote: QuoteSchema,
    }),
  ),
  items: z.array(
    z.object({
      period: z.enum(PERIODS),
      name: z.string(),
      amount: z.string(),
      frequency: z.enum(FREQUENCIES),
      category: z.enum(CATEGORIES),
      label: z.string().nullable().describe('The word the document itself uses to sort this item, or null'),
      quote: QuoteSchema,
    }),
  ),
})

export type RawExpenditure = z.infer<typeof ExpenditureSchema>

const QUESTION = `Find what the documents say about how much the client spends now, and how much they expect to spend or need in retirement.

totals: every overall spending figure, from every document.
- Return each figure even when documents disagree, and even when it is £0. Copy amounts exactly as printed. Never add up or convert anything yourself.
- period: "current" is spending at the date of advice. "retirement" is spending, or the income they say they need to live on, once retired. If one figure is given as both, such as what they need in retirement to keep up their current spending, return it once for each.
- frequency: only what the document says. Use "not_stated" if it does not say.
- covers: "everything" when it is said or shown to include discretionary spending. "essential_and_lifestyle" when it is said to leave discretionary spending out. "part" when it leaves something else out, such as debt repayments, or covers essential spending only; say what in leaves_out. "not_stated" when it is just called total expenditure.
- household: true when the figure is for the client and their partner together.
- approximate: true when the document gives the figure as "about", "around", "approximately", "roughly" or similar, such as an income target in an objective. Never round an exact figure yourself.
- Leave out disposable income, single debts, figures read from a chart, and spending in a stress test or other "what if" case.

items: every line of any list that sets out the client's spending item by item.
- Return every line, including two lines with the same name for different people. Do not merge or total them. Leave out subtotals when the lines that make them up are listed.
- A debt or bill mentioned on its own in ordinary text is not a list.
- Put items under "retirement" only when the list is about spending in retirement.
- label: the document's own word for the group, such as "Essential", "Lifestyle" or "Discretionary". The quote must include it.
- category: follow the document's label ("Essential" or "Basic" is basic). With no label: basic is housing, bills, food, insurance, essential travel and debt repayments; lifestyle is regular spending that supports how they live, such as clothing, phones, hobbies and child costs; discretionary is what they could easily stop, such as holidays, meals out, gifts and saving.
- The quote must include the item's name and its amount.`

export function askExpenditure(ctx: AskContext, secondReader: boolean): Promise<RawExpenditure> {
  return ask(ctx, secondReader ? `${SECOND_READER}\n\n${QUESTION}` : QUESTION, ExpenditureSchema, `expenditure${secondReader ? ' (second reader)' : ''}`)
}

/* ---------- Checking the figures ---------- */

type Figure = { perYear: number; frequency: Frequency; evidence: Evidence; printed: string }
type Total = Figure & Pick<RawExpenditure['totals'][number], 'covers' | 'leaves_out' | 'household'> & { approximate: boolean }
type Item = Figure & { name: string; category: Category; labelled: boolean }
type Checked = { totals: Total[]; items: Item[]; ignored: string[] }

const MONEY = { kind: 'money' } as FieldDef

const ROUNDING_TOLERANCE = 0.05

/**
 * The reader sometimes forgets to mark a rounded figure, so the words quoted for it are checked as well.
 * Only the words directly before this amount count: "£2,759 (about £33,100 a year)" gives an exact monthly figure.
 */
function statesRounded(quote: string, amount: string): boolean {
  const target = Number(amount)
  for (const m of quote.matchAll(/\b(about|around|approx\.?|approximately|roughly|circa|c\.)?\s*£\s?([\d,]+(?:\.\d+)?)/gi)) {
    if (Number(m[2].replace(/,/g, '')) === target) return Boolean(m[1])
  }
  return false
}
const gbp = (n: number | string) => `£${Number(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

function check(raw: RawExpenditure, period: Period, documents: SourceDocument[]): Checked {
  const ignored: string[] = []
  const figure = (r: { amount: string; frequency: (typeof FREQUENCIES)[number]; quote: z.infer<typeof QuoteSchema> }, name: string): Figure | null => {
    const value = normaliseValue(MONEY, r.amount)
    const evidence = locateQuote(documents, r.quote.document, r.quote.page, r.quote.quote)
    if (value === null || !evidence || !quoteStates(MONEY, value, evidence.quote)) {
      ignored.push(`${name} of ${r.amount} was left out because it is not in the words quoted for it.`)
      return null
    }
    if (r.frequency === 'not_stated') {
      ignored.push(`${name} of ${gbp(value)} (${formatSource(evidence)}) was left out because the document does not say how often it is paid.`)
      return null
    }
    return { perYear: Number(value) * PER_YEAR[r.frequency], frequency: r.frequency, evidence, printed: value }
  }

  const totals: Total[] = []
  for (const t of raw.totals.filter((r) => r.period === period)) {
    const f = figure(t, 'A total')
    if (!f) continue
    if (f.perYear === 0) ignored.push(`${formatSource(f.evidence)} shows ${gbp(0)}, which looks like an empty form, so it was ignored.`)
    else totals.push({ ...f, covers: t.covers, leaves_out: t.leaves_out, household: t.household, approximate: Boolean(t.approximate) || statesRounded(f.evidence.quote, f.printed) })
  }
  // A rounded figure is only a competing answer when no exact figure exists for the same kind of spending.
  // The reader may label the rounded figure differently ("not stated" against "everything"), so a figure within 5% of an exact one is the same figure rounded.
  const exact = totals.filter((t) => !t.approximate)
  const exactCovers = new Set(exact.map((t) => t.covers))
  const roundsAnExact = (t: Total) => exact.some((e) => Math.abs(e.perYear - t.perYear) <= e.perYear * ROUNDING_TOLERANCE)
  for (let i = totals.length - 1; i >= 0; i -= 1) {
    const t = totals[i]
    if (t.approximate && (exactCovers.has(t.covers) || roundsAnExact(t))) {
      ignored.push(`${formatSource(t.evidence)} gives about ${gbp(t.printed)} ${perText(t.frequency === 'annually' ? 'Annually' : 'Monthly').trim()}. It was left out because an exact figure is given elsewhere.`)
      totals.splice(i, 1)
    }
  }
  const items: Item[] = []
  for (const i of raw.items.filter((r) => r.period === period)) {
    const f = figure(i, `"${i.name}"`)
    if (f && f.perYear > 0) items.push({ ...f, name: i.name, category: i.category, labelled: Boolean(i.label && squash(f.evidence.quote).includes(squash(i.label))) })
  }
  return { totals, items, ignored: [...new Set(ignored)] }
}

const inBasis = (perYear: number, basis: Basis) => String(Math.round((perYear / (basis === 'Monthly' ? 12 : 1)) * 100) / 100)

/* ---------- Breakdown ---------- */

type Breakdown = { items: Item[]; source: string }

/** One list is used, never a mix, so nothing is counted twice. The fullest list wins, then the preferred document. */
function breakdowns(items: Item[], documents: SourceDocument[], field: FieldDef): Breakdown[] {
  const byDocument = Map.groupBy(items, (i) => i.evidence.documentId)
  return [...byDocument.values()]
    .map((list) => ({ items: list, source: list[0].evidence.source }))
    .sort((a, b) => b.items.length - a.items.length || sourceRank(field, documents, a.items[0].evidence) - sourceRank(field, documents, b.items[0].evidence))
}

const sumOf = (items: Item[], category: Category) => items.filter((i) => i.category === category).reduce((n, i) => n + i.perYear, 0)

/** "the Fact Find", but "Research 3" when documents of one type are numbered. */
const named = (source: string, first = false) => (/\d$/.test(source) ? source : `${first ? 'The' : 'the'} ${source}`)

const FEWER_ITEMS = 0.5

function categoryAnswer(field: FieldDef, category: Category, lists: Breakdown[], second: Item[], basis: Basis, documents: SourceDocument[]): Answer {
  if (!lists.length) return blankAnswer('not_found', 'No document lists the spending item by item.')
  const [best, ...rest] = lists
  const chosen = best.items.filter((i) => i.category === category)
  if (!chosen.length) return blankAnswer('not_found', `${named(best.source, true)} has no items of this kind.`)

  // A much shorter list elsewhere only covers part of the spending, so it is not a competing answer.
  const comparable = [best, ...rest.filter((l) => l.items.length >= best.items.length * FEWER_ITEMS)]
  const candidates: Candidate[] = []
  for (const list of comparable) {
    const items = list.items.filter((i) => i.category === category)
    const value = inBasis(sumOf(list.items, category), basis)
    if (items.length && !candidates.some((c) => sameValue(field, c.value, value))) candidates.push({ value, evidence: items.map((i) => i.evidence), note: null })
  }

  const value = candidates[0].value
  const exact = chosen.length === 1 && chosen[0].labelled && sameValue(field, chosen[0].printed, value)
  const parts = chosen.map((i) => `${i.name} ${gbp(inBasis(i.perYear, basis))}`).join(', ')
  const reason = [
    chosen.length > 1 ? `Added up from ${chosen.length} items in ${named(best.source)}: ${parts}.` : `One item in ${named(best.source)}: ${parts}.`,
    chosen.every((i) => i.labelled) ? null : 'The document does not sort all of these itself, so FileTrace chose the group.',
  ]
    .filter(Boolean)
    .join(' ')

  const secondLists = breakdowns(second, documents, field)
  const secondList = secondLists.find((l) => l.source === best.source) ?? secondLists[0]
  const secondValue = secondList ? inBasis(sumOf(secondList.items, category), basis) : null
  const warnings = secondValue && sameValue(field, secondValue, value) ? [] : [secondValue ? `A second check added up to ${gbp(secondValue)}.` : 'A second check did not find these items.']
  return { status: candidates.length > 1 ? 'conflict' : exact ? 'found' : 'worked_out', value, reason, candidates, warnings }
}

/* ---------- Stated totals ---------- */

/** Converting a yearly figure to months leaves pennies, and a document may round it. Those are the same total. */
const sameTotal = (field: FieldDef, a: string, b: string) => sameValue(field, a, b) || Math.abs(Number(a) - Number(b)) <= Math.max(1, Math.abs(Number(a)) * 0.001)

/** Best source first. A figure backed by more documents comes before one the same document gives on its own. */
function toCandidates(field: FieldDef, totals: Total[], basis: Basis, documents: SourceDocument[]) {
  const groups: { value: string; totals: Total[] }[] = []
  for (const t of totals) {
    const value = inBasis(t.perYear, basis)
    const same = groups.find((g) => sameTotal(field, g.value, value))
    if (same) same.totals.push(t)
    else groups.push({ value, totals: [t] })
  }
  const rank = (t: Total) => sourceRank(field, documents, t.evidence)
  const support = (g: { totals: Total[] }) => new Set(g.totals.map((t) => t.evidence.documentId)).size
  for (const g of groups) g.totals.sort((a, b) => rank(a) - rank(b))
  return groups.sort((a, b) => rank(a.totals[0]) - rank(b.totals[0]) || support(b) - support(a))
}

function totalAnswer(field: FieldDef, first: Total[], second: Total[], basis: Basis, documents: SourceDocument[], missing: string): Answer {
  const known = toCandidates(field, first, basis, documents)
  const checked = toCandidates(field, second, basis, documents)
  const unseen = checked.filter((c) => !known.some((k) => sameTotal(field, k.value, c.value)))
  const groups = toCandidates(field, [...known, ...unseen].flatMap((g) => g.totals), basis, documents)
  if (!groups.length) return blankAnswer('not_found', missing)

  const [best] = groups
  const warnings: string[] = []
  if (unseen.length) warnings.push(`Only a second check found ${unseen.map((c) => gbp(c.value)).join(', ')}.`)
  if (!checked.some((c) => sameTotal(field, c.value, best.value))) warnings.push('A second check did not find this figure.')

  const [main] = best.totals
  const converted = !sameValue(field, main.printed, best.value)
  const reasons = [
    converted ? `Converted from ${gbp(main.printed)}, paid ${main.frequency.replace('_', '-')}.` : null,
    main.covers === 'not_stated' ? 'The document does not say whether this includes discretionary spending. It is treated as if it does.' : null,
    best.totals.some((t) => t.household) ? 'This is for the household, not the client alone.' : null,
  ].filter(Boolean)
  return {
    status: groups.length > 1 ? 'conflict' : converted || main.covers === 'not_stated' ? 'worked_out' : 'found',
    value: best.value,
    reason: reasons.join(' ') || null,
    candidates: groups.map((g) => ({ value: g.value, evidence: g.totals.map((t) => t.evidence), note: null })),
    warnings,
  }
}

const SAYS_HOW_OFTEN = /week|fortnight|month|quarter|year|annual|annum|\bp\.?\s?[cma]\.?m?\b/i

function basisAnswer(basis: Basis | null, figures: Figure[]): Answer {
  if (!basis) return blankAnswer('not_found', 'No spending figure was found.')
  const printedThisWay = figures.filter((f) => f.frequency === (basis === 'Monthly' ? 'monthly' : 'annually'))
  const evidence = (printedThisWay.length ? printedThisWay : figures).map((f) => f.evidence)
  const clear = evidence.filter((e) => SAYS_HOW_OFTEN.test(e.quote))
  const mixed = printedThisWay.length < figures.length
  return {
    status: clear.length && !mixed ? 'found' : 'worked_out',
    value: basis,
    reason: mixed ? `Some amounts are given another way and were converted to ${basis === 'Monthly' ? 'monthly' : 'yearly'}.` : clear.length ? null : 'Taken from the heading above the figures.',
    candidates: [{ value: basis, evidence: clear.length ? clear.slice(0, 3) : evidence.slice(0, 3), note: null }],
    warnings: [],
  }
}

/* ---------- Putting a period together ---------- */

const ADDS_UP = 0.02

function resolvePeriod(period: Period, rawFirst: RawExpenditure, rawSecond: RawExpenditure, documents: SourceDocument[], answers: Record<string, Answer>) {
  const id = (name: string) => `exp_${period === 'current' ? 'cur' : 'ret'}_${name}`
  const field = (name: string) => FIELD_BY_ID.get(id(name))!
  const first = check(rawFirst, period, documents)
  const second = check(rawSecond, period, documents)
  // One reader may find only the rounded figure ("about £33,000 a year") while the other finds the exact one, so each is checked against both.
  const exactAnywhere = [...first.totals, ...second.totals].filter((t) => !t.approximate)
  const isRoundedCopy = (t: Total) => t.approximate && exactAnywhere.some((e) => Math.abs(e.perYear - t.perYear) <= e.perYear * ROUNDING_TOLERANCE)
  first.totals = first.totals.filter((t) => !isRoundedCopy(t))
  second.totals = second.totals.filter((t) => !isRoundedCopy(t))

  const lists = breakdowns(first.items.length ? first.items : second.items, documents, field('basic'))
  const totals = first.totals.length ? first.totals : second.totals
  const used: Figure[] = lists.length ? lists[0].items : totals
  const basis: Basis | null = used.length ? (used.every((f) => f.frequency === 'annually') ? 'Annually' : 'Monthly') : null
  answers[id('basis')] = basisAnswer(basis, used)
  const show: Basis = basis ?? 'Monthly'

  for (const category of CATEGORIES) answers[id(category)] = categoryAnswer(field(category), category, lists, second.items, show, documents)

  const covering = (list: Total[], ...covers: Total['covers'][]) => list.filter((t) => covers.includes(t.covers))
  const all = totalAnswer(field('all'), covering(first.totals, 'everything', 'not_stated'), covering(second.totals, 'everything', 'not_stated'), show, documents, 'No document gives a total for all spending.')
  const stated = totalAnswer(field('total'), covering(first.totals, 'essential_and_lifestyle'), covering(second.totals, 'essential_and_lifestyle'), show, documents, 'No document gives this total.')
  answers[id('all')] = all

  const hasBreakdown = [answers[id('basic')], answers[id('lifestyle')]].some((a) => a.value !== null)
  if (hasBreakdown) {
    // The sheet uses a stated total instead of the breakdown when both are filled in.
    const also = stated.value === null ? '' : ` ${formatSource(stated.candidates[0].evidence[0])} gives ${gbp(stated.value)}.`
    answers[id('total')] = blankAnswer('not_needed', `The sheet adds up the breakdown below instead.${also}`)
  } else if (stated.value === null && all.value !== null) {
    answers[id('total')] = blankAnswer('not_found', 'Only a total for all spending was found. The sheet\'s own total leaves discretionary spending out, so that figure goes in the comments instead.')
  } else {
    answers[id('total')] = stated
  }

  const parts = totals.filter((t) => t.covers === 'part')
  const describe = (t: Total) => `${formatSource(t.evidence)} also gives ${gbp(inBasis(t.perYear, show))}${perText(show)}, which ${t.leaves_out ? `leaves out: ${t.leaves_out}` : 'covers only part of the spending'}.`
  if (parts.length) all.reason = [all.reason, ...new Set(parts.map(describe))].filter(Boolean).join(' ')

  const listed = lists.length ? CATEGORIES.reduce((n, c) => n + sumOf(lists[0].items, c), 0) : 0
  if (listed && all.value !== null) {
    const sum = Number(inBasis(listed, show))
    const gap = Number(all.value) - sum
    if (Math.abs(gap) / sum > ADDS_UP) all.warnings.push(`The items listed in ${named(lists[0].source)} add up to ${gbp(sum)}${perText(show)}, which is ${gbp(Math.abs(gap))} ${gap > 0 ? 'less' : 'more'} than this.`)
  }
  const target = all.value !== null || !lists.length ? all : answers[id('basic')]
  target.warnings.push(...first.ignored)
}

export function resolveExpenditure(first: RawExpenditure, second: RawExpenditure, documents: SourceDocument[], answers: Record<string, Answer>) {
  for (const period of PERIODS) resolvePeriod(period, first, second, documents, answers)
  const retirement = ['all', 'total', 'basic', 'lifestyle', 'discretionary'].some((n) => answers[`exp_ret_${n}`].value !== null)
  if (retirement && answers.exp_captured?.value === 'No') answers.exp_captured.warnings.push('A retirement spending figure was found, which does not fit with "No".')
}
