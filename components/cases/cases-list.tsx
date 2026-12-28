import Link from 'next/link'
import { FolderOpen } from 'lucide-react'
import { DateText } from '@/components/app/date-text'
import { SheetCell, StatusCell, type CaseReadStatus } from '@/components/cases/all-cases-table'
import type { ProjectOption } from '@/components/cases/case-form-dialog'
import type { SheetState } from '@/components/cases/iaat-callout'
import { MoveCaseMenu } from '@/components/cases/move-case-menu'

export type CaseRow = {
  id: string
  caseRef: string
  projectId: string | null
  documentCount: number
  status: CaseReadStatus
  sheet: SheetState
  createdAt: string
}

/** One status per row: a reading problem comes first, otherwise the assessment's state. */
function CaseRowStatus({ status, sheet, documentCount }: Pick<CaseRow, 'status' | 'sheet' | 'documentCount'>) {
  if (status === 'empty' || status === 'failed' || status === 'reading') return <StatusCell status={status} />
  return <SheetCell sheet={sheet} hasDocuments={documentCount > 0} />
}

export function CasesList({ clientId, cases, projects }: { clientId: string; cases: CaseRow[]; projects: ProjectOption[] }) {
  return (
    <ul className="flex flex-col divide-y divide-border">
      {cases.map((c) => (
        <li key={c.id} className="flex items-center pr-2 hover:bg-accent/60 focus-within:bg-accent/60">
          <Link
            href={`/dashboard/clients/${clientId}/cases/${c.id}`}
            className="flex min-w-0 flex-1 items-center gap-4 px-4 py-3 focus-visible:outline-none"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-brand-muted text-brand">
              <FolderOpen className="size-4" aria-hidden="true" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-medium">
                <span className="font-normal text-muted-foreground">Case </span>
                <span className="font-mono">{c.caseRef}</span>
              </span>
              <span className="truncate text-xs text-muted-foreground">
                Added <DateText value={c.createdAt} />
                <span aria-hidden="true"> · </span>
                {c.documentCount} {c.documentCount === 1 ? 'document' : 'documents'}
              </span>
            </span>
            <span className="shrink-0">
              <CaseRowStatus status={c.status} sheet={c.sheet} documentCount={c.documentCount} />
            </span>
          </Link>
          <MoveCaseMenu caseId={c.id} caseRef={c.caseRef} projectId={c.projectId} projects={projects} />
        </li>
      ))}
    </ul>
  )
}
