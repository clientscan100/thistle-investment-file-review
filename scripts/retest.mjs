// pnpm test:read
// Re-reads the three Pritchard PDFs through the running dev server (all three in parallel) and
// prints status, size and gaps per document. Exit code 1 if any document does not finish as "done".
// Run pnpm test:iaat afterwards to compare the IAAT answers with the key.
import fs from 'node:fs'
import path from 'node:path'
import { base, caseId, checkCaseMatchesFixtures, connect, fail, signIn, tmpDir } from './lib/test-session.mjs'

const session = connect()
const cookie = await signIn(session)
const { admin } = session

const { data: docs, error } = await admin
  .from('client_documents')
  .select('id,name,review_type,content_markdown,extraction_report')
  .eq('case_id', caseId)
if (error) fail(`Could not load the case documents: ${error.message}`)
checkCaseMatchesFixtures(docs)

const before = path.join(tmpDir, 'read-before.json')
fs.writeFileSync(before, JSON.stringify(docs))
console.log(`Previous readings saved to ${before}: ${docs.map((d) => `${d.name} ${d.content_markdown?.length ?? 0} chars`).join(' | ')}`)

const started = Date.now()
const reads = await Promise.all(
  docs.map(async (d) => {
    const t = Date.now()
    const res = await fetch(`${base}/api/documents/${d.id}/extract`, { method: 'POST', headers: { cookie } })
    return `${d.name}: HTTP ${res.status} ${(await res.text()).slice(0, 200)} in ${Math.round((Date.now() - t) / 1000)}s`
  }),
)
console.log(reads.join('\n'))

const { data: after } = await admin
  .from('client_documents')
  .select('id,name,extraction_status,extraction_error,content_markdown,gap_count,overall_confidence')
  .eq('case_id', caseId)
for (const d of after) {
  console.log(`${d.name}: ${d.extraction_status} ${d.extraction_error ?? ''} | ${d.content_markdown?.length ?? 0} chars | gaps ${d.gap_count}`)
}
const after_file = path.join(tmpDir, 'read-after.json')
fs.writeFileSync(after_file, JSON.stringify(after))
console.log(`Re-read took ${Math.round((Date.now() - started) / 1000)}s. New readings saved to ${after_file}`)

if (after.some((d) => d.extraction_status !== 'done')) fail('A document did not finish reading.', 1)
