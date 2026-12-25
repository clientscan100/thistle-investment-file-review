// pnpm test:iaat
// Re-runs the IAAT on the Pritchard case, compares every answer with
// tests/fixtures/pritchard/expected.json and prints match / mismatch / not found per field.
// Exit code 1 if a field that matched in tests/fixtures/pritchard/baseline.json is now a mismatch.
//
// Options:
//   --compare-only <result.json>   skip the run, compare a saved result (the `answers` JSON)
//   --write-baseline               record the fields that match in this run as the new baseline
//   --out <file>                   where to save the run's result (default: <tmp>/iaat-result.json)
import fs from 'node:fs'
import path from 'node:path'
import { base, caseId, checkCaseMatchesFixtures, connect, fail, fixtureDir, signIn, tmpDir } from './lib/test-session.mjs'
import { MATCH, checkSummary, compare, print } from './lib/compare-iaat.mjs'

const args = process.argv.slice(2)
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)
const compareOnly = option('--compare-only')
const out = option('--out') ?? path.join(tmpDir, 'iaat-result.json')

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const expected = readJson(path.join(fixtureDir, 'expected.json'))
const baselineFile = path.join(fixtureDir, 'baseline.json')
const baseline = fs.existsSync(baselineFile) ? readJson(baselineFile) : { matched: [] }

let result
if (compareOnly) {
  result = readJson(compareOnly)
} else {
  const session = connect()
  const cookie = await signIn(session)
  const { data: docs, error } = await session.admin.from('client_documents').select('id,name,review_type,extraction_status').eq('case_id', caseId)
  if (error) fail(`Could not load the case documents: ${error.message}`)
  checkCaseMatchesFixtures(docs)
  const notDone = docs.filter((d) => d.extraction_status !== 'done')
  if (notDone.length) fail(`Documents not read yet: ${notDone.map((d) => d.name).join(', ')}. Run pnpm test:read first.`)

  const started = Date.now()
  const res = await fetch(`${base}/api/cases/${caseId}/iaat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ documents: docs.map((d) => ({ id: d.id, type: d.review_type, included: true })) }),
  })
  console.log(`IAAT run: HTTP ${res.status} in ${Math.round((Date.now() - started) / 1000)}s`)
  if (!res.ok) fail(`The IAAT run failed: ${(await res.text()).slice(0, 300)}`)
  const { data: saved, error: savedError } = await session.admin.from('case_extractions').select('result,status').eq('case_id', caseId).single()
  if (savedError || !saved?.result) fail(`No saved result for the case: ${savedError?.message ?? 'empty'}`)
  console.log(`Saved status: ${saved.status}. Result written to ${out}\n`)
  fs.writeFileSync(out, JSON.stringify(saved.result))
  result = saved.result
}

const answers = result.answers ?? result
const comparison = compare(answers, expected.fields, baseline.matched)
print(comparison)

const summaryProblems = checkSummary(result.summary, readJson(path.join(fixtureDir, 'summary-facts.json')))
console.log(summaryProblems.length ? `\nFAIL: Recommendation Summary\n- ${summaryProblems.join('\n- ')}` : '\nRecommendation Summary: every expected fact is present, nothing forbidden, every point has a source.')

if (args.includes('--write-baseline')) {
  const gateway = fs.readFileSync(path.join(fixtureDir, '..', '..', '..', 'lib', 'ai', 'gateway.ts'), 'utf8')
  const model = gateway.match(/anthropic\/claude-[\w.-]+/)?.[0] ?? 'unknown'
  const matched = comparison.rows.filter((r) => r.outcome === MATCH).map((r) => r.id)
  fs.writeFileSync(baselineFile, JSON.stringify({ recordedAt: new Date().toISOString().slice(0, 10), model, matched }, null, 1) + '\n')
  console.log(`Baseline written: ${matched.length} matching fields (${model}).`)
}

process.exit(comparison.regressions.length || summaryProblems.length ? 1 : 0)
