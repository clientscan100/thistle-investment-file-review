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
  // The firm rows prefer the company's own details (Company settings). When the test company is not the
  // firm in the documents, the row is flagged as a conflict; the documents' value must still be a candidate.
  if (expected.orCompanyConflict && answer.status === 'conflict') {
    return (answer.candidates ?? []).some((c) => text(c.value) === text(expected.equals)) ? MATCH : MISMATCH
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

// Product answers are keyed field@product-slug, but the model invents the slug ("ferncastle-isa-david"
// one run, "ferncastle-stocks-and-shares-isa-david" the next). So products are matched by what they
// are (product type + owner), never by the slug the model happened to choose.
const productSlugs = (keys) => [...new Set(keys.filter((k) => k.includes('@')).map((k) => k.split('@')[1]))]

function matchProducts(answers, expectedFields) {
  const answerSlugs = productSlugs(Object.keys(answers))
  const valueOf = (slug) => ({
    type: text(answers[`p_type@${slug}`]?.value),
    owner: text(answers[`p_owner@${slug}`]?.value),
    lump: answers[`p_lump@${slug}`]?.value,
  })
  const taken = new Set()
  const map = new Map()
  const slugsInKey = productSlugs(Object.keys(expectedFields))
  // Exact slug matches first, so a correctly named product is never handed to another one.
  for (const slug of slugsInKey) if (answerSlugs.includes(slug)) (map.set(slug, slug), taken.add(slug))
  for (const slug of slugsInKey) {
    if (map.has(slug)) continue
    const wantType = text(expectedFields[`p_type@${slug}`]?.equals)
    const wantOwner = text(expectedFields[`p_owner@${slug}`]?.equals)
    const wantLump = expectedFields[`p_lump@${slug}`]?.equals
    const free = answerSlugs.filter((s) => !taken.has(s))
    const sameKind = free.filter((s) => valueOf(s).type === wantType && valueOf(s).owner === wantOwner)
    const sameKindAndLump = sameKind.filter((s) => typeof wantLump === 'number' && sameNumber(valueOf(s).lump, wantLump))
    const pick = sameKind.length === 1 ? sameKind[0] : sameKindAndLump.length === 1 ? sameKindAndLump[0] : undefined
    if (pick) (map.set(slug, pick), taken.add(pick))
  }
  return map
}

// Last resort when a product could not be matched by content: the model sometimes names a product by
// its owner ("...-sipp" one run, "...-sipp-david" the next), so accept the slug followed by a suffix.
function findAnswer(answers, id, productMap) {
  if (answers[id]) return answers[id]
  if (!id.includes('@')) return undefined
  const [field, slug] = id.split('@')
  const matched = productMap.get(slug)
  if (matched && answers[`${field}@${matched}`]) return answers[`${field}@${matched}`]
  const suffixed = Object.keys(answers).find((k) => k.startsWith(`${id}-`))
  return suffixed ? answers[suffixed] : undefined
}

export function compare(answers, expectedFields, baselineMatched = []) {
  const productMap = matchProducts(answers, expectedFields)
  const rows = Object.entries(expectedFields).map(([id, expected]) => {
    const answer = findAnswer(answers, id, productMap)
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

// Checks the Recommendation Summary against tests/fixtures/pritchard/summary-facts.json.
// Returns the list of problems; an empty list means it passed.
export function checkSummary(summary, facts) {
  if (!summary) return ['The result has no summary (filled in before the summary tab was added?).']
  if (summary.status !== 'found') return [`The summary was not written: ${summary.reason ?? 'no reason given'}`]
  const problems = []
  const points = [...summary.overview, ...summary.products.flatMap((g) => g.points), ...summary.other]
  const text = [...points.map((p) => p.text), ...summary.products.map((g) => g.heading)].join('\n')
  for (const p of points) if (!p.evidence?.length) problems.push(`No source for: ${p.text.slice(0, 80)}`)
  for (const f of facts.required) if (!new RegExp(f.pattern, 'i').test(text)) problems.push(`Missing: ${f.name}`)
  for (const f of facts.forbidden) if (new RegExp(f.pattern, 'i').test(text)) problems.push(`Should not appear: ${f.name}`)
  if (summary.products.length !== facts.productBlocks) problems.push(`Expected ${facts.productBlocks} product blocks, got ${summary.products.length}`)
  for (const g of summary.products) if (!g.productId) problems.push(`Block not matched to a product: ${g.heading}`)
  for (const w of summary.warnings ?? []) problems.push(`Warning from the run: ${w}`)
  return problems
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
