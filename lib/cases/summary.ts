import type { CaseReadStatus } from '@/components/cases/all-cases-table'
import type { SheetState } from '@/components/cases/iaat-callout'
import { shownStatus } from '@/lib/documents/running'
import { isSheetRunning } from '@/lib/iaat/running'

export type CaseExtraction = { status: string; started_at: string | null }
export type CaseDocumentStatus = { extraction_status: string; extracted_at: string | null; created_at: string }

export function caseSheet(extraction: CaseExtraction | CaseExtraction[] | null): SheetState {
  const row = Array.isArray(extraction) ? extraction[0] : extraction
  if (!row) return 'none'
  if (isSheetRunning(row.status, row.started_at)) return 'running'
  return row.status === 'done' ? 'done' : 'failed'
}

function readStatus(statuses: string[]): CaseReadStatus {
  if (statuses.length === 0) return 'empty'
  if (statuses.includes('failed')) return 'failed'
  if (statuses.some((s) => s === 'pending' || s === 'running')) return 'reading'
  return 'read'
}

/** A read that stopped or never started counts as failed, so the case is not shown as reading forever. */
export function caseReadStatus(docs: CaseDocumentStatus[]): CaseReadStatus {
  return readStatus(docs.map((d) => shownStatus(d.extraction_status, d.extracted_at, null, d.created_at).status))
}
