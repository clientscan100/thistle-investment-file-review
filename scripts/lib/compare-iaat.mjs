// Compares an IAAT result (the `answers` object) with tests/fixtures/pritchard/expected.json.
export const MATCH = 'match'
export const MISMATCH = 'mismatch'
export const NOT_FOUND = 'not found'

const EMPTY_STATUSES = new Set(['not_found', 'not_needed', 'unreadable'])

const text = (v) => String(v ?? '').toLowerCase().replace(/\s+/g, ' ').replace(/\.$/, '').trim()
const number = (v) => Number(String(v ?? '').replace(/[£,%\s]/g, ''))
const sameNumber = (a, b) => Number.isFinite(number(a)) && Math.abs(number(a) - number(b)) < 0.005
const isEmpty = (a) => !a || EMPTY_STATUSES.has(a.status) || a.value === null || a.value === undefined || String(a.value).trim() === ''
const show = (v) => (v === null || v === undefined || v === '' ? '(nothing)' : String(v).replace(/\s+/g, ' ').slice(0, 60))

function judge(expected, answer) {
  if (expected.blank) return isEmpty(answer) ? MATCH : MISMATCH
  if (isEmpty(answer) && !expected.conflict) return NOT_FOUND
  if (expected.conflict) {
    if (!answer || isEmpty(answer)) return NOT_FOUND
    const values = (answer.candidates ?? []).map((c) => c.value)
    const all = expected.conflict.every((e) => values.some((v) => sameNumber(v, e)))
    return answer.status === 'conflict' && sameNumber(answer.value, expected.conflict[0]) && all ? MATCH : MISMATCH
  }
  if (expected.contains) {
    const got = text(answer.value)
    return expected.contains.every((w) => got.includes(text(w))) ? MATCH : MISMATCH
  }
  if (typeof expected.equals === 'number') return sameNumber(answer.value, expected.equals) ? MATCH : MISMATCH
  return text(answer.value) === text(expected.equals) ? MATCH : MISMATCH
}

function describeExpected(e) {
  if (e.blank) return '(nothing)'
  if (e.conflict) return `conflict ${e.conflict.join(' vs ')}`
  if (e.contains) return `contains ${e.contains.join(' + ')}`
  return String(e.equals)
}

function describeGot(a) {
  if (!a) return '(no answer)'
  return a.status === 'conflict' ? `conflict ${(a.candidates ?? []).map((c) => c.value).join(' vs ')}` : `${show(a.value)} [${a.status}]`
}

// The model sometimes names a product by its owner ("...-sipp" one run, "...-sipp-david" the next).
// Product answers are keyed field@product-slug, so accept the slug followed by an owner suffix.
function findAnswer(answers, id) {
  if (answers[id]) return answers[id]
  if (!id.includes('@')) return undefined
  const suffixed = Object.keys(answers).find((k) => k.startsWith(`${id}-`))
  return suffixed ? answers[suffixed] : undefined
}

export function compare(answers, expectedFields, baselineMatched = []) {
  const rows = Object.entries(expectedFields).map(([id, expected]) => {
    const answer = findAnswer(answers, id)
    return { id, trap: expected.trap, outcome: judge(expected, answer), expected: describeExpected(expected), got: describeGot(answer) }
  })
  const totals = { [MATCH]: 0, [MISMATCH]: 0, [NOT_FOUND]: 0 }
  for (const r of rows) totals[r.outcome] += 1
  const outcomeOf = new Map(rows.map((r) => [r.id, r.outcome]))
  // Regression = matched in the recorded baseline, now wrong. Matched before, now missing is only a warning.
  const regressions = baselineMatched.filter((id) => outcomeOf.get(id) === MISMATCH)
  const lost = baselineMatched.filter((id) => outcomeOf.get(id) === NOT_FOUND)
  return { rows, totals, regressions, lost }
}

export function print({ rows, totals, regressions, lost }) {
  const label = { [MATCH]: 'match', [MISMATCH]: 'MISMATCH', [NOT_FOUND]: 'not found' }
  for (const r of rows) {
    const line = `${label[r.outcome].padEnd(9)}  ${r.id}${r.trap ? `  (trap ${r.trap})` : ''}`
    console.log(r.outcome === MATCH ? line : `${line}\n${' '.repeat(11)}expected: ${r.expected}\n${' '.repeat(11)}got:      ${r.got}`)
  }
  console.log(`\nTotals over ${rows.length} fields in the key: ${totals[MATCH]} match, ${totals[MISMATCH]} mismatch, ${totals[NOT_FOUND]} not found`)
  if (lost.length) console.log(`Warning: matched in the baseline, now not found: ${lost.join(', ')}`)
  if (regressions.length) console.log(`FAIL: matched in the baseline, now a mismatch: ${regressions.join(', ')}`)
  else console.log('No field that matched in the baseline is now a mismatch.')
}
