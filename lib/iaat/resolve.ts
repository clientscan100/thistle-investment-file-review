import 'server-only'

import type { RawAnswer } from '@/lib/iaat/ask'
import { CASE_DEPENDS_ON, DEPENDS_ON, MAX_OBJECTIVES, productKey, type FieldDef } from '@/lib/iaat/fields'
import { locateQuote, type SourceDocument } from '@/lib/iaat/sources'
import { formatSource, type Answer, type Candidate, type Evidence } from '@/lib/iaat/types'
import { ageOn, displayValue, isOffList, normaliseValue, quoteStates, sameValue } from '@/lib/iaat/values'

/** Notes are written in the reader's own words, so two versions of the same fact are not a conflict. */
const isComparable = (field: FieldDef) => field.kind !== 'text'

const DATE_FIELD = { kind: 'date', guidance: '' } as FieldDef

/** These two answers are lists of dates on purpose, so their dates are never "as at" dates. */
const OWN_DATE_RULES = new Set(['kyc_date', 'meeting_note_date'])

const slashDate = (iso: string) => iso.split('-').reverse().join('/')

/**
 * Different values given for different dates are not a disagreement. The Fact Find value stays (or the preferred one
 * when no Fact Find gives it) and the others, with their dates, go in the comments.
 */
function keepFactFindValue(field: FieldDef, candidates: Candidate[], documents: SourceDocument[]): { candidates: Candidate[]; otherDates: string[] } {
  const same = { candidates, otherDates: [] }
  if (!isComparable(field) || field.datesConflict || OWN_DATE_RULES.has(field.id) || candidates.length < 2) return same
  const dates = candidates.map((c) => c.asAt)
  if (dates.some((d) => !d) || new Set(dates).size !== dates.length) return same
  const factFinds = new Set(documents.filter((d) => d.type === 'fact_find').map((d) => d.id))
  const keep = candidates.find((c) => c.evidence.some((e) => factFinds.has(e.documentId))) ?? candidates[0]
  const otherDates = candidates
    .filter((c) => c !== keep)
    .map((c) => `${displayValue(field, c.value)} as at ${slashDate(c.asAt!)} (${[...new Set(c.evidence.map(formatSource))].join('; ')})`)
  return { candidates: [keep], otherDates }
}

const RENAME_NOTE = /\b(?:old|older|former|formerly|previous|previously|renamed|now called|now known as|current name|new name|newer name|equivalent|same (?:risk )?(?:level|profile|category|rating))\b/i

/**
 * When a document says one risk label is the old or new name of another ("Moderate" in version 3 is "Balanced" in
 * version 4), they are one answer. The preferred source's label stays and the other label is mentioned in the note.
 */
function mergeRenamedLabels(field: FieldDef, candidates: Candidate[]): Candidate[] {
  if (!field.renamedLabels || candidates.length < 2) return candidates
  const [best, ...others] = candidates
  const renamed = (c: Candidate) => c.note !== null && RENAME_NOTE.test(c.note)
  if (!others.every(renamed) && !(candidates.length === 2 && renamed(best))) return candidates
  const labels = others.map((c) => `"${c.value}"`).join(', ')
  return [{ ...best, evidence: [...best.evidence, ...others.flatMap((c) => c.evidence)], note: `${best.note ? `${best.note} ` : ''}Another document calls this ${labels}.` }]
}

/** The pattern for this answer, for a judgement question that is Found when the quoted words say it outright. */
function statedByQuote(field: FieldDef, best: Candidate): boolean {
  if (!field.judgement || !field.foundWhen) return false
  const key = Object.keys(field.foundWhen).find((k) => k.toLowerCase() === best.value.toLowerCase())
  return Boolean(key && best.evidence.some((e) => field.foundWhen![key].test(e.quote)))
}

export const blankAnswer = (status: Answer['status'], reason: string | null = null): Answer => ({ status, value: null, reason, candidates: [], warnings: [] })

type Checked = { candidates: Candidate[]; rejected: string[] }

/** Keeps only values that are valid for the question and whose quotes are really in the documents. */
function checkValues(field: FieldDef, raw: RawAnswer | undefined, documents: SourceDocument[]): Checked {
  const candidates: Candidate[] = []
  const rejected: string[] = []
  if (!raw || raw.outcome === 'not_found' || raw.outcome === 'unreadable') return { candidates, rejected }
  for (const v of raw.values) {
    const value = normaliseValue(field, v.value)
    const evidence = v.quotes.map((q) => locateQuote(documents, q.document, q.page, q.quote)).filter((e): e is Evidence => e !== null)
    if (value === null || !evidence.length) {
      rejected.push(v.value)
      continue
    }
    const same = candidates.find((c) => isComparable(field) && sameValue(field, c.value, value))
    if (same) same.evidence.push(...evidence)
    else candidates.push({ value, evidence, note: v.note, asAt: v.as_at ? normaliseValue(DATE_FIELD, v.as_at) : null })
  }
  return { candidates, rejected }
}

/** True when the second reader gave the same value, even if the words they quoted could not be matched. */
function agrees(field: FieldDef, raw: RawAnswer, value: string) {
  return raw.values.some((v) => {
    const other = normaliseValue(field, v.value)
    return other !== null && sameValue(field, value, other)
  })
}

const PART_TOLERANCE = 0.011

/** A charge split between two transfers is one charge, so parts that add up to the main figure are not a disagreement. */
function mergeParts(field: FieldDef, candidates: Candidate[]): Candidate[] {
  if (field.kind !== 'money' || candidates.length < 3) return candidates
  const [best, ...others] = candidates
  const sum = others.reduce((n, c) => n + Number(c.value), 0)
  if (Math.abs(sum - Number(best.value)) > PART_TOLERANCE) return candidates
  const parts = others.map((c) => displayValue(field, c.value)).join(' + ')
  return [{ ...best, evidence: [...best.evidence, ...others.flatMap((c) => c.evidence)], note: `Also shown in parts: ${parts}.` }]
}

/** 0 for the question's preferred type of document, then 1, 2 and so on. */
export function sourceRank(field: FieldDef, documents: SourceDocument[], e: Evidence) {
  const i = field.sources.indexOf(documents.find((d) => d.id === e.documentId)!.type)
  return i < 0 ? field.sources.length : i
}

function sortByPreference(field: FieldDef, candidates: Candidate[], documents: SourceDocument[]) {
  const rank = (e: Evidence) => sourceRank(field, documents, e)
  for (const c of candidates) c.evidence.sort((a, b) => rank(a) - rank(b))
  return candidates.sort((a, b) => rank(a.evidence[0]) - rank(b.evidence[0]))
}

export function resolveAnswer(
  field: FieldDef,
  first: RawAnswer | undefined,
  second: RawAnswer | undefined,
  documents: SourceDocument[],
): Answer {
  const checked = checkValues(field, first, documents)
  let candidates = mergeParts(field, sortByPreference(field, checked.candidates, documents))
  const warnings: string[] = []

  const secondCandidates = second && isComparable(field) ? checkValues(field, second, documents).candidates : []
  // The second reader may quote the same answer correctly. Then the first reader's bad quote does not matter.
  const rejected = checked.rejected.filter((r) => {
    const value = normaliseValue(field, r)
    return !value || !secondCandidates.some((c) => sameValue(field, c.value, value))
  })
  if (rejected.length) {
    warnings.push(`An answer of "${rejected.join('", "')}" was rejected because the words quoted for it are not in the documents.`)
  }

  if (second && isComparable(field)) {
    const known = candidates.length
    const unseen = secondCandidates.filter((o) => !candidates.some((c) => sameValue(field, c.value, o.value)))
    if (!known && unseen.length) {
      candidates = sortByPreference(field, unseen, documents)
      if (!first || !agrees(field, first, candidates[0].value)) warnings.push('Only the second check found this. The first check did not.')
    } else if (unseen.length) {
      candidates = mergeParts(field, [...candidates, ...unseen])
      if (candidates.length > known) warnings.push(`A second check also gave ${unseen.map((o) => displayValue(field, o.value)).join(', ')}.`)
    } else if (known && !agrees(field, second, candidates[0].value)) {
      warnings.push('A second check did not find an answer to this.')
    }
  }

  if (!candidates.length) {
    const unreadable = first?.outcome === 'unreadable' || second?.outcome === 'unreadable'
    return { ...blankAnswer(unreadable ? 'unreadable' : 'not_found', first?.reason ?? null), warnings }
  }

  const dated = keepFactFindValue(field, candidates, documents)
  candidates = mergeRenamedLabels(field, dated.candidates)
  const best = candidates[0]
  if (isOffList(field, best.value)) warnings.push('This wording is not on the sheet\'s list. Excel will accept it, with a prompt.')

  let status: Answer['status'] = 'found'
  let reason = first?.reason ?? null
  if (isComparable(field) && candidates.length > 1) {
    status = 'conflict'
  } else if (statedByQuote(field, best)) {
    reason = null
  } else if (field.judgement || first?.outcome !== 'stated') {
    status = 'worked_out'
  } else if (!best.evidence.some((e) => quoteStates(field, best.value, e.quote))) {
    status = 'worked_out'
    reason ??= 'The quoted words support this answer but do not state it.'
  }
  return { status, value: best.value, reason, candidates, warnings, ...(dated.otherDates.length ? { otherDates: dated.otherDates } : {}) }
}

/* ---------- Rules agreed on 22 December 2026 ---------- */

/**
 * The latest dated entry in documents of one type, on or before the advice. With more than one Fact Find or set of
 * meeting notes, the latest date across all of them is used.
 */
function latestDateRule(
  answer: Answer,
  adviceDate: string | null,
  documents: SourceDocument[],
  rule: { type: 'fact_find' | 'meeting_notes'; name: string; noDocuments: Answer; whenDated: string },
): Answer {
  const ids = new Set(documents.filter((d) => d.type === rule.type).map((d) => d.id))
  if (!ids.size) return rule.noDocuments
  const dated = answer.candidates.filter((c) => c.evidence.some((e) => ids.has(e.documentId)))
  const usable = dated.filter((c) => !adviceDate || c.value <= adviceDate).sort((a, b) => b.value.localeCompare(a.value))
  if (!usable.length) {
    return blankAnswer('not_found', dated.length ? `Every date in the ${rule.name} is after the date of advice.` : `The ${rule.name} does not show ${rule.whenDated}.`)
  }
  const later = dated.length - usable.length
  return {
    status: 'worked_out',
    value: usable[0].value,
    reason: `The latest date ${rule.whenDated}${adviceDate ? ', on or before the date of advice' : ''}.${later ? ' Later dates were ignored.' : ''}`,
    candidates: usable,
    warnings: adviceDate ? [] : ['The date of advice is not known, so this has not been checked against it.'],
  }
}

/** Date of last fact find = the last Fact Find update on or before the advice. */
export function applyKycRule(kyc: Answer, adviceDate: string | null, documents: SourceDocument[]): Answer {
  return latestDateRule(kyc, adviceDate, documents, {
    type: 'fact_find',
    name: 'Fact Find',
    noDocuments: blankAnswer('not_found', 'There is no Fact Find in this case.'),
    whenDated: 'the Fact Find was completed or updated',
  })
}

/** Agreed with Thistle on 23 December 2026: filled in only when meeting notes exist, otherwise left blank. */
export function applyMeetingNoteRule(answer: Answer, adviceDate: string | null, documents: SourceDocument[]): Answer {
  return latestDateRule(answer, adviceDate, documents, {
    type: 'meeting_notes',
    name: 'Meeting Notes',
    noDocuments: blankAnswer('not_needed', 'There are no Meeting Notes in this case.'),
    whenDated: 'a meeting or call was recorded in the Meeting Notes',
  })
}

/** Never mentioned = "No", but only when every document could be read in full. */
export function applyInsistentRule(answer: Answer, documents: SourceDocument[]): Answer {
  if (answer.value !== null) return answer
  if (!documents.some((d) => d.type === 'suitability_report')) return blankAnswer('not_found', 'There is no Suitability Report in this case.')
  const unread = documents.filter((d) => d.hasUnreadableParts)
  if (unread.length) {
    return blankAnswer('not_found', `Not mentioned, but part of the ${unread.map((d) => d.label).join(' and the ')} could not be read, so it cannot be ruled out.`)
  }
  return { ...blankAnswer('worked_out', 'Not mentioned in any document.'), value: 'No' }
}

/**
 * A Risk Profile Questionnaire on file means a tool was used, and the tool's name is the file's name
 * (the sheet's own note for these rows). Without one, the answers found in the documents stand.
 */
export function applyRiskToolRule(answers: Record<string, Answer>, documents: SourceDocument[]) {
  const questionnaire = documents.find((d) => d.type === 'risk_questionnaire')
  if (!questionnaire) return
  const name = questionnaire.name.replace(/\.[a-z0-9]+$/i, '')
  const reason = 'A Risk Profile Questionnaire is on file.'
  for (const [tool, toolName] of [
    ['risk_tool', 'risk_tool_name'],
    ['capacity_tool', 'capacity_tool_name'],
  ]) {
    if (answers[tool]?.value !== 'No') answers[tool] = { ...blankAnswer('worked_out', reason), value: 'Yes' }
    if (answers[tool].value === 'Yes' && answers[toolName]?.value === null) {
      answers[toolName] = { ...blankAnswer('worked_out', `Taken from the name of the Risk Profile Questionnaire file. ${reason}`), value: name }
    }
  }
}

/* ---------- Cross-checks between answers ---------- */

const MIN_ADVICE_DATE = '2018-01-03'
const CHARGE_TOLERANCE = 0.02

function warn(answer: Answer | undefined, text: string) {
  if (answer && answer.value !== null) answer.warnings.push(text)
}

const numberOf = (a: Answer | undefined) => (a?.value == null ? null : Number(a.value))
const gbp = (n: number) => `£${n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

function checkCharge(answers: Record<string, Answer>, poundsKey: string, percentKey: string, invested: number, name: string) {
  const amount = numberOf(answers[poundsKey])
  const percent = numberOf(answers[percentKey])
  if (!amount || !percent) return
  const expected = (invested * percent) / 100
  if (Math.abs(expected - amount) / amount > CHARGE_TOLERANCE) {
    warn(answers[poundsKey], `${percent}% of the ${gbp(invested)} invested would be ${gbp(expected)}. Check the ${name} charge.`)
  }
}

const COST_LAYERS = [
  { id: 'p_ongoing', name: 'product' },
  { id: 'p_platform_ongoing', name: 'platform' },
  { id: 'p_dim_ongoing', name: 'DIM' },
  { id: 'p_fund_ongoing', name: 'underlying investment' },
]

/** One charge entered against two layers would overstate what the client pays. */
function checkRepeatedCosts(answers: Record<string, Answer>, productId: string) {
  const layers = COST_LAYERS.map((l) => ({ ...l, answer: answers[productKey(l.id, productId)] })).filter((l) => Number(l.answer?.value) > 0)
  layers.forEach((a, i) => {
    for (const b of layers.slice(i + 1)) {
      if (a.answer.value !== b.answer.value) continue
      const text = `The ${a.name} and ${b.name} costs are both ${a.answer.value}%. Check this is not one charge counted twice.`
      warn(a.answer, text)
      warn(b.answer, text)
    }
  })
}

/** Arithmetic and date checks. These add warnings and never change an answer. */
export function crossCheck(answers: Record<string, Answer>, productIds: string[], today: string) {
  const advice = answers.advice_date?.value
  if (advice && advice > today) warn(answers.advice_date, 'This date is in the future.')
  if (advice && advice < MIN_ADVICE_DATE) warn(answers.advice_date, 'The sheet only accepts advice given on or after 3 January 2018.')

  for (const id of ['client_dob', 'partner_dob']) {
    const dob = answers[id]?.value
    if (!dob || !advice) continue
    const age = ageOn(dob, advice)
    if (age < 18 || age > 105) warn(answers[id], `This would make them ${age} at the time of advice.`)
  }

  for (let n = 1; n <= MAX_OBJECTIVES; n += 1) {
    const needed = answers[`obj_${n}_date`]
    if (advice && needed?.value && needed.value < advice) warn(needed, 'This is before the date of advice.')
  }

  const mortgageEnd = answers.fin_mortgage_end
  if (advice && mortgageEnd?.value && mortgageEnd.value < advice) warn(mortgageEnd, 'This is before the date of advice.')
  for (const prefix of ['fin', 'pfin']) {
    const date = answers[`${prefix}_state_pension_date`]
    const dob = answers[prefix === 'fin' ? 'client_dob' : 'partner_dob']?.value
    if (date?.value && dob) {
      const age = ageOn(dob, date.value)
      if (age < 55 || age > 75) warn(date, `This would make them ${age} at their state pension date. Check it.`)
    }
  }
  for (let slot = 1; slot <= 5; slot += 1) {
    const fund = numberOf(answers[`ex${slot}_fund_value`])
    const transfer = numberOf(answers[`ex${slot}_transfer_value`])
    if (fund && transfer && Math.abs(fund - transfer) / Math.max(fund, transfer) > 0.5) {
      warn(answers[`ex${slot}_transfer_value`], `The transfer value is very different from the fund value of ${gbp(fund)}. Check both.`)
    }
  }

  for (const id of productIds) checkRepeatedCosts(answers, id)

  const lumps = productIds.map((id) => numberOf(answers[productKey('p_lump', id)]))
  if (lumps.length && lumps.every((n) => n !== null)) {
    const invested = lumps.reduce<number>((sum, n) => sum + (n ?? 0), 0)
    if (invested > 0) {
      checkCharge(answers, 'initial_pounds', 'initial_percent', invested, 'initial')
      const initial = numberOf(answers.initial_pounds) ?? 0
      const afterCharge = invested - initial
      const ongoing = numberOf(answers.ongoing_pounds)
      const percent = numberOf(answers.ongoing_percent)
      const matchesAfterCharge = ongoing && percent && Math.abs((afterCharge * percent) / 100 - ongoing) / ongoing <= CHARGE_TOLERANCE
      if (!matchesAfterCharge) checkCharge(answers, 'ongoing_pounds', 'ongoing_percent', invested, 'ongoing')
    }
  }
}

/** Marks questions that do not apply, such as the platform's name when there is no platform. */
export function markNotNeeded(answers: Record<string, Answer>, productIds: string[]) {
  for (const id of productIds) {
    for (const [child, parent] of Object.entries(DEPENDS_ON)) {
      const childKey = productKey(child, id)
      if (answers[productKey(parent, id)]?.value === 'No' && answers[childKey]?.value === null) {
        answers[childKey] = blankAnswer('not_needed', 'The question above was answered "No".')
      }
    }
  }
  for (const [child, parent] of Object.entries(CASE_DEPENDS_ON)) {
    const parentValue = answers[parent]?.value
    const noAnswer = parent === 'fin_mortgage' ? parentValue === '0' : parentValue === 'No'
    if (noAnswer && answers[child]?.value === null) {
      answers[child] = blankAnswer('not_needed', parent === 'fin_mortgage' ? 'There is no mortgage.' : 'The question above was answered "No".')
    }
  }
  for (const who of ['client', 'partner']) {
    if (answers[`${who}_health`]?.value === 'Good' && answers[`${who}_health_notes`]?.value === null) {
      answers[`${who}_health_notes`] = blankAnswer('not_needed', 'Health was recorded as good.')
    }
    if (answers[`${who}_vulnerable`]?.value === 'No' && answers[`${who}_vulnerable_notes`]?.value === null) {
      answers[`${who}_vulnerable_notes`] = blankAnswer('not_needed', 'Not recorded as vulnerable.')
    }
  }
}

export function partnerNotNeeded(): Answer {
  return blankAnswer('not_needed', 'The advice is for one person.')
}

export function sourceList(answer: Answer): string {
  const best = answer.candidates[0]
  return best ? [...new Set(best.evidence.map(formatSource))].join('; ') : ''
}
