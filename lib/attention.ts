import { cache } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isStoppedRead } from '@/lib/documents/running'
import { isSheetRunning } from '@/lib/iaat/running'

export type AttentionCase = {
  caseId: string
  clientId: string
  caseRef: string
  /** Number of documents or sheets in this state for the case. */
  count: number
}

export type Attention = {
  failedDocuments: AttentionCase[]
  readingDocuments: AttentionCase[]
  runningSheets: AttentionCase[]
  failedSheets: AttentionCase[]
  /** Everything still working in the background, for the sidebar indicator. */
  runningTotal: number
  /** Everything that needs a person to act. */
  attentionTotal: number
}

type CaseJoin = { case_ref: string; client_id: string } | { case_ref: string; client_id: string }[] | null

function caseOf(joined: CaseJoin) {
  return Array.isArray(joined) ? (joined[0] ?? null) : joined
}

function group(rows: { caseId: string; clientId: string; caseRef: string }[]): AttentionCase[] {
  const byCase = new Map<string, AttentionCase>()
  for (const row of rows) {
    const existing = byCase.get(row.caseId)
    if (existing) existing.count += 1
    else byCase.set(row.caseId, { ...row, count: 1 })
  }
  return [...byCase.values()]
}

/** What is running or needs a person across the company's cases. Row level security limits it to the user's own company. */
export const getAttention = cache(async function getAttention(supabase: SupabaseClient): Promise<Attention> {
  const [documents, sheets] = await Promise.all([
    supabase
      .from('client_documents')
      .select('case_id, extraction_status, extracted_at, created_at, cases(case_ref, client_id)')
      .in('extraction_status', ['failed', 'running', 'pending'])
      .limit(500),
    supabase
      .from('case_extractions')
      .select('case_id, status, started_at, cases(case_ref, client_id)')
      .in('status', ['failed', 'running'])
      .limit(200),
  ])

  const failedDocs: { caseId: string; clientId: string; caseRef: string }[] = []
  const readingDocs: { caseId: string; clientId: string; caseRef: string }[] = []
  for (const d of documents.data ?? []) {
    const kase = caseOf(d.cases as unknown as CaseJoin)
    if (!kase) continue
    const row = { caseId: d.case_id as string, clientId: kase.client_id, caseRef: kase.case_ref }
    if (d.extraction_status === 'failed' || isStoppedRead(d.extraction_status, d.extracted_at, d.created_at)) failedDocs.push(row)
    else readingDocs.push(row)
  }

  const runningSheets: { caseId: string; clientId: string; caseRef: string }[] = []
  const failedSheets: { caseId: string; clientId: string; caseRef: string }[] = []
  for (const s of sheets.data ?? []) {
    const kase = caseOf(s.cases as unknown as CaseJoin)
    if (!kase) continue
    const row = { caseId: s.case_id as string, clientId: kase.client_id, caseRef: kase.case_ref }
    if (isSheetRunning(s.status, s.started_at)) runningSheets.push(row)
    else failedSheets.push(row)
  }

  const attention = {
    failedDocuments: group(failedDocs),
    readingDocuments: group(readingDocs),
    runningSheets: group(runningSheets),
    failedSheets: group(failedSheets),
  }
  return {
    ...attention,
    runningTotal: readingDocs.length + runningSheets.length,
    attentionTotal: attention.failedDocuments.length + attention.failedSheets.length,
  }
})
