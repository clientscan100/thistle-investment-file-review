import type { ExtractionProgress } from '@/lib/documents/progress'
import type { SheetProgress } from '@/lib/iaat/types'

export type CaseStatus = {
  documents: { id: string; status: string; progress: ExtractionProgress | null }[]
  sheet: { running: boolean; progress: SheetProgress | null } | null
}

/** One string per document's id and status, so a page can tell when any of them changes. */
export function documentStatusKey(documents: { id: string; status: string }[]) {
  return documents
    .map((d) => `${d.id}:${d.status}`)
    .sort()
    .join(',')
}
