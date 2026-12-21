import Link from 'next/link'
import { FolderKanban, FolderOpen, Building2 } from 'lucide-react'
import { SearchForm } from '@/components/app/search-form'
import { ClickableRow } from '@/components/app/clickable-row'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { formatDate } from '@/lib/format'

export type ClientRow = {
  id: string
  name: string
  companyNumber: string | null
  reference: string | null
  primaryContact: string | null
  updatedAt: string
  projectCount: number
  caseCount: number
}

export function ClientsTable({ clients, initialQuery }: { clients: ClientRow[]; initialQuery: string }) {
  return (
    <div className="flex flex-col gap-4">
      <SearchForm
        path="/dashboard"
        label="Search clients"
        placeholder="Search by entity, company number, contact or reference"
        initialQuery={initialQuery}
      />

      {clients.length === 0 ? (
        <Empty className="rounded-lg border border-dashed border-border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Building2 aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>{initialQuery ? 'No matching clients' : 'No clients yet'}</EmptyTitle>
            <EmptyDescription>
              {initialQuery
                ? 'Try a different entity name, company number or reference.'
                : 'Add your first corporate client to start organising their projects and cases.'}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-brand-muted text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Legal entity</th>
                <th scope="col" className="hidden px-4 py-3 font-medium md:table-cell">Reference</th>
                <th scope="col" className="hidden px-4 py-3 font-medium lg:table-cell">Primary contact</th>
                <th scope="col" className="hidden px-4 py-3 font-medium sm:table-cell">Projects</th>
                <th scope="col" className="px-4 py-3 font-medium">Cases</th>
                <th scope="col" className="hidden px-4 py-3 font-medium md:table-cell">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {clients.map((c) => (
                <ClickableRow key={c.id} href={`/dashboard/clients/${c.id}`}>
                  <td className="px-4 py-3">
                    <Link href={`/dashboard/clients/${c.id}`} className="flex flex-col font-medium text-brand hover:underline">
                      {c.name}
                      {c.companyNumber ? (
                        <span className="font-mono text-xs font-normal text-muted-foreground">Company no. {c.companyNumber}</span>
                      ) : null}
                    </Link>
                  </td>
                  <td className="hidden px-4 py-3 font-mono text-xs md:table-cell">{c.reference ?? '—'}</td>
                  <td className="hidden px-4 py-3 text-muted-foreground lg:table-cell">{c.primaryContact ?? '—'}</td>
                  <td className="hidden px-4 py-3 sm:table-cell">
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <FolderKanban className="size-3.5" aria-hidden="true" />
                      {c.projectCount}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                      <FolderOpen className="size-3.5" aria-hidden="true" />
                      {c.caseCount}
                    </span>
                  </td>
                  <td className="hidden px-4 py-3 text-muted-foreground md:table-cell">{formatDate(c.updatedAt)}</td>
                </ClickableRow>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
