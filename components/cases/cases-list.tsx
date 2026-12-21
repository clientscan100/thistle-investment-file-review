import Link from 'next/link'
import { FolderOpen } from 'lucide-react'
import { formatDate } from '@/lib/format'

export type CaseRow = {
  id: string
  caseRef: string
  projectRef: string | null
  documentCount: number
  createdAt: string
}

export function CasesList({ clientId, cases }: { clientId: string; cases: CaseRow[] }) {
  if (!cases.length) {
    return <p className="text-sm text-muted-foreground">No cases yet. Add a case to start uploading documents.</p>
  }

  return (
    <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
      {cases.map((c) => (
        <li key={c.id}>
          <Link
            href={`/dashboard/clients/${clientId}/cases/${c.id}`}
            className="flex items-center gap-4 px-4 py-3 hover:bg-accent/60 focus-visible:bg-accent/60 focus-visible:outline-none"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-brand-muted text-brand">
              <FolderOpen className="size-4" aria-hidden="true" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate font-mono text-sm font-medium">{c.caseRef}</span>
              <span className="truncate text-xs text-muted-foreground">{c.projectRef || 'No project reference'}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end text-xs text-muted-foreground">
              <span>
                {c.documentCount} {c.documentCount === 1 ? 'document' : 'documents'}
              </span>
              <span>{formatDate(c.createdAt)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
