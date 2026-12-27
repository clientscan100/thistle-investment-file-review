import Link from 'next/link'
import { FolderOpen } from 'lucide-react'
import { ClickableRow } from '@/components/app/clickable-row'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { DateText } from '@/components/app/date-text'

export type AllCasesRow = {
  id: string
  caseRef: string
  clientId: string
  clientName: string
  projectRef: string | null
  documentCount: number
  createdAt: string
}

export function AllCasesTable({ cases, searching }: { cases: AllCasesRow[]; searching: boolean }) {
  if (cases.length === 0) {
    return (
      <Empty className="rounded-lg border border-dashed border-border bg-card">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FolderOpen aria-hidden="true" />
          </EmptyMedia>
          <EmptyTitle>{searching ? 'No matching cases' : 'No cases yet'}</EmptyTitle>
          <EmptyDescription>
            {searching ? (
              'Try a different case reference, client or project.'
            ) : (
              <>
                Cases are added from a client. <Link href="/dashboard">Go to clients</Link>
              </>
            )}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border bg-card">
      <table className="w-full text-sm">
        <thead className="border-b border-border bg-brand-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">Case</th>
            <th scope="col" className="px-4 py-3 font-medium">Client</th>
            <th scope="col" className="hidden px-4 py-3 font-medium md:table-cell">Project</th>
            <th scope="col" className="hidden px-4 py-3 font-medium sm:table-cell">Documents</th>
            <th scope="col" className="hidden px-4 py-3 font-medium lg:table-cell">Added</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {cases.map((c) => (
            <ClickableRow key={c.id} href={`/dashboard/clients/${c.clientId}/cases/${c.id}`}>
              <td className="px-4 py-3">
                <Link
                  href={`/dashboard/clients/${c.clientId}/cases/${c.id}`}
                  className="font-mono font-medium text-brand hover:underline"
                >
                  {c.caseRef}
                </Link>
              </td>
              <td className="px-4 py-3">
                <Link href={`/dashboard/clients/${c.clientId}`} className="text-brand hover:underline">
                  {c.clientName}
                </Link>
              </td>
              <td className="hidden px-4 py-3 text-muted-foreground md:table-cell">{c.projectRef ?? '—'}</td>
              <td className="hidden px-4 py-3 text-muted-foreground sm:table-cell">{c.documentCount}</td>
              <td className="hidden px-4 py-3 text-muted-foreground lg:table-cell"><DateText value={c.createdAt} /></td>
            </ClickableRow>
          ))}
        </tbody>
      </table>
    </div>
  )
}
