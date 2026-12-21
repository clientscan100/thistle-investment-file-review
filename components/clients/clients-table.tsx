'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { FolderKanban, FolderOpen, Search, UsersRound } from 'lucide-react'
import { Input } from '@/components/ui/input'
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
  const router = useRouter()
  const [query, setQuery] = useState(initialQuery)
  const [pending, startTransition] = useTransition()

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    startTransition(() => router.replace(query.trim() ? `/dashboard?q=${encodeURIComponent(query.trim())}` : '/dashboard'))
  }

  return (
    <div className="flex flex-col gap-4">
      <form role="search" onSubmit={onSubmit} className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <label htmlFor="client-search" className="sr-only">
          Search clients
        </label>
        <Input
          id="client-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by entity, company number, contact or reference"
          className="bg-card pl-9"
          aria-busy={pending}
        />
      </form>

      {clients.length === 0 ? (
        <Empty className="rounded-lg border border-dashed border-border bg-card">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <UsersRound aria-hidden="true" />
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
                <tr key={c.id} className="hover:bg-accent/60">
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
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
