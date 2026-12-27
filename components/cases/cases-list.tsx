import Link from 'next/link'
import { FolderOpen } from 'lucide-react'
import { DateText } from '@/components/app/date-text'
import type { ProjectOption } from '@/components/cases/case-form-dialog'
import { MoveCaseMenu } from '@/components/cases/move-case-menu'

export type CaseRow = {
  id: string
  caseRef: string
  projectId: string | null
  documentCount: number
  createdAt: string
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
              <span className="truncate text-xs text-muted-foreground">Added <DateText value={c.createdAt} /></span>
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {c.documentCount} {c.documentCount === 1 ? 'document' : 'documents'}
            </span>
          </Link>
          <MoveCaseMenu caseId={c.id} caseRef={c.caseRef} projectId={c.projectId} projects={projects} />
        </li>
      ))}
    </ul>
  )
}
