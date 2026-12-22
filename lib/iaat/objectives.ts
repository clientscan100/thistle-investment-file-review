import 'server-only'

import { z } from 'zod'
import { squash } from '@/lib/documents/verify'
import { ask, QuoteSchema, SECOND_READER, type AskContext } from '@/lib/iaat/ask'
import { FIELD_BY_ID, MAX_OBJECTIVES, type FieldDef } from '@/lib/iaat/fields'
import { blankAnswer } from '@/lib/iaat/resolve'
import { locateQuote, type SourceDocument } from '@/lib/iaat/sources'
import { formatSource, type Answer, type Evidence } from '@/lib/iaat/types'
import { displayValue, normaliseValue, quoteStates } from '@/lib/iaat/values'

const ObjectivesSchema = z.object({
  objectives: z.array(
    z.object({
      text: z.string(),
      quotes: z.array(QuoteSchema),
      amount: z.string().nullable(),
      date: z.string().nullable(),
      date_words: z.string().nullable().describe('The words the document uses for when it is needed'),
      elsewhere: z.enum(['same', 'different', 'not_recorded']),
      elsewhere_note: z.string().nullable(),
      elsewhere_quotes: z.array(QuoteSchema),
    }),
  ),
  only_elsewhere: z.array(z.object({ text: z.string(), quotes: z.array(QuoteSchema) })),
})

export type RawObjectives = z.infer<typeof ObjectivesSchema>
type RawObjective = RawObjectives['objectives'][number]

const QUESTION = `List the client's objectives for this advice, as the Suitability Report sets them out. If there is no Suitability Report, use the Fact Find or meeting notes.

objectives:
- One entry per separate objective. If the report repeats one in several places, list it once and quote the clearest place first. Reasons, background and the adviser's recommendations are not objectives.
- Order: by the priority the documents give, if they rank the objectives. Otherwise in the order the report first gives them.
- text: copy the objective word for word from the first quote, leaving out words before and after it that are not needed. Do not reword it. Keep it under 300 characters where you can.
- amount: how much money the objective needs, only when the same place says so. date: when it is needed, only when day, month and year are known ("by the end of March 2027" is 2027-03-31). date_words: the document's own words for when, or null. The words for an amount or date must be inside one of the quotes.
- elsewhere: whether the Fact Find or meeting notes record the same objective. "same" means the same aim, even in other words. "different" means they record it with a different aim, amount or timing; say how in elsewhere_note. Quote where they record it. Use "not_recorded" when they do not mention it.

only_elsewhere:
- Clear objectives the client gives in the Fact Find or meeting notes that the Suitability Report's objectives leave out. Only real aims with a quote. Do not include answers about risk, charges or background. Copy each one word for word, in brief. Return an empty list if there are none.`

export function askObjectives(ctx: AskContext, secondReader: boolean): Promise<RawObjectives> {
  return ask(ctx, secondReader ? `${SECOND_READER}\n\n${QUESTION}` : QUESTION, ObjectivesSchema, `objectives${secondReader ? ' (second reader)' : ''}`)
}

type Located = RawObjective & { evidence: Evidence[] }

const SIMILAR = 0.6
const words = (text: string) => new Set(text.toLowerCase().match(/[a-z]{4,}|\d+/g) ?? [])

/** Two readers may cut the same sentence differently, so most of the shorter one's words must appear in the other. */
function isSame(a: string, b: string) {
  const [x, y] = [squash(a), squash(b)]
  if (x.includes(y) || y.includes(x)) return true
  const [p, q] = [words(a), words(b)]
  const shared = [...p].filter((w) => q.has(w)).length
  return shared / Math.max(1, Math.min(p.size, q.size)) >= SIMILAR
}

function locateAll(documents: SourceDocument[], quotes: z.infer<typeof QuoteSchema>[]): Evidence[] {
  return quotes.map((q) => locateQuote(documents, q.document, q.page, q.quote)).filter((e): e is Evidence => e !== null)
}

const isStated = (o: Located) => o.evidence.some((e) => squash(e.quote).includes(squash(o.text)))
const quoted = (texts: string[]) => texts.map((t) => `"${t}"`).join('; ')

/** An amount or date that belongs to one objective. It must be in the words quoted for that objective. */
function detail(field: FieldDef, objective: Located, other: Located | undefined, raw: string | null): Answer {
  const value = raw === null ? null : normaliseValue(field, raw)
  const isDate = field.kind === 'date'
  if (value === null) {
    const vague = isDate && objective.date_words
    return blankAnswer('not_found', vague ? `The document says "${objective.date_words}", which is not an exact date.` : `No ${isDate ? 'date' : 'amount'} is given for this objective.`)
  }
  const stating = objective.evidence.filter((e) => quoteStates(field, value, e.quote))
  const wordsQuoted = objective.date_words && objective.evidence.some((e) => squash(e.quote).includes(squash(objective.date_words!)))
  if (!stating.length && !(isDate && wordsQuoted)) {
    return { ...blankAnswer('not_found'), warnings: [`An answer of "${displayValue(field, value)}" was rejected because it is not in the words quoted for this objective.`] }
  }
  const secondValue = other && normaliseValue(field, (isDate ? other.date : other.amount) ?? '')
  return {
    status: stating.length ? 'found' : 'worked_out',
    value,
    reason: stating.length ? null : `Worked out from "${objective.date_words}".`,
    candidates: [{ value, evidence: stating.length ? stating : objective.evidence, note: null }],
    warnings: other && secondValue !== value ? [secondValue ? `A second check gave ${displayValue(field, secondValue)}.` : 'A second check did not find this.'] : [],
  }
}

/** Compares the objective with the Fact Find and meeting notes, as the sheet's own notes ask. */
function compareWithRecords(objective: Located, documents: SourceDocument[]): { evidence: Evidence[]; warnings: string[] } {
  const records = documents.filter((d) => d.type === 'fact_find' || d.type === 'meeting_notes')
  const recordIds = new Set(records.map((d) => d.id))
  if (!records.length || objective.evidence.every((e) => recordIds.has(e.documentId))) return { evidence: [], warnings: [] }
  const names = records.map((d) => d.label).join(' or ')
  if (objective.elsewhere === 'not_recorded') return { evidence: [], warnings: [`This objective was not found in the ${names}.`] }
  const evidence = locateAll(documents, objective.elsewhere_quotes).filter((e) => recordIds.has(e.documentId))
  if (!evidence.length) return { evidence, warnings: [`It could not be confirmed that the ${names} records this objective.`] }
  if (objective.elsewhere === 'same') return { evidence, warnings: [] }
  const where = [...new Set(evidence.map(formatSource))].join('; ')
  return { evidence, warnings: [`Recorded differently in the ${where}.${objective.elsewhere_note ? ` ${objective.elsewhere_note}` : ''}`] }
}

export function resolveObjectives(first: RawObjectives, second: RawObjectives, documents: SourceDocument[], answers: Record<string, Answer>) {
  const locate = (raw: RawObjectives): Located[] => raw.objectives.filter((o) => o.text.trim()).map((o) => ({ ...o, text: o.text.trim(), evidence: locateAll(documents, o.quotes) }))
  const all = { first: locate(first), second: locate(second).filter((o) => o.evidence.length) }
  const confirmed = all.first.filter((o) => o.evidence.length)
  const rejected = all.first.filter((o) => !o.evidence.length && !all.second.some((s) => isSame(s.text, o.text)))
  const fromSecond = !confirmed.length && all.second.length > 0
  const found = fromSecond ? all.second : confirmed
  const missedByFirst = fromSecond ? [] : all.second.filter((s) => !found.some((f) => isSame(f.text, s.text)))
  const ranked = answers.obj_prioritised?.value === 'Yes'

  for (let n = 1; n <= MAX_OBJECTIVES; n += 1) {
    const [text, amount, date] = [`obj_${n}`, `obj_${n}_amount`, `obj_${n}_date`]
    const objective = found[n - 1]
    if (!objective) {
      const reason = found.length ? `Only ${found.length} ${found.length === 1 ? 'objective was' : 'objectives were'} found.` : 'No objective was found.'
      answers[text] = blankAnswer(n === 1 ? 'not_found' : 'not_needed', reason)
      for (const id of [amount, date]) answers[id] = blankAnswer('not_needed', 'There is no objective in this row.')
      continue
    }
    const other = fromSecond ? undefined : all.second.find((s) => isSame(s.text, objective.text))
    const comparison = compareWithRecords(objective, documents)
    const stated = isStated(objective)
    const warnings = [...comparison.warnings]
    if (fromSecond) warnings.push('Only the second check found this. The first check did not.')
    else if (!other) warnings.push('A second check did not list this as an objective.')
    answers[text] = {
      status: stated ? 'found' : 'worked_out',
      value: objective.text,
      reason: [stated ? null : 'Summarised from the quoted words.', ranked || found.length === 1 ? null : 'Listed in the order the report gives them.'].filter(Boolean).join(' ') || null,
      candidates: [{ value: objective.text, evidence: [...objective.evidence, ...comparison.evidence], note: null }],
      warnings,
    }
    answers[amount] = detail(FIELD_BY_ID.get(amount)!, objective, other, objective.amount)
    answers[date] = detail(FIELD_BY_ID.get(date)!, objective, other, objective.date)
  }
  if (missedByFirst.length) answers.obj_1.warnings.push(`A second check also listed ${quoted(missedByFirst.map((o) => o.text))}.`)
  if (rejected.length) answers.obj_1.warnings.push(`${quoted(rejected.map((o) => o.text))} was left out because the words quoted for it are not in the documents.`)

  answers.obj_comments = comments(found, first, documents)
}

function comments(found: Located[], raw: RawObjectives, documents: SourceDocument[]): Answer {
  const lines: string[] = []
  const evidence: Evidence[] = []
  const extra = found.slice(MAX_OBJECTIVES)
  if (extra.length) {
    lines.push(`The report gives ${found.length} objectives. Not shown above: ${quoted(extra.map((o) => o.text))}.`)
    evidence.push(...extra.flatMap((o) => o.evidence))
  }
  const elsewhere = raw.only_elsewhere
    .map((o) => ({ text: o.text.trim(), evidence: locateAll(documents, o.quotes) }))
    .filter((o) => o.text && o.evidence.length && !found.some((f) => isSame(f.text, o.text)))
  if (elsewhere.length) {
    lines.push('Recorded elsewhere but not listed as an objective in the report:')
    lines.push(...elsewhere.map((o) => `- ${o.text} (${formatSource(o.evidence[0])})`))
    evidence.push(...elsewhere.flatMap((o) => o.evidence))
  }
  if (!lines.length) return blankAnswer('not_found', 'Nothing to add.')
  const value = lines.join('\n')
  return { status: 'worked_out', value, reason: null, candidates: [{ value, evidence, note: null }], warnings: [] }
}
