import Link from 'next/link'
import { PageHeader } from '@/components/app/page-header'
import { SearchForm } from '@/components/app/search-form'
import { parseSort } from '@/components/app/sort-header'
import {
  AllCasesTable,
  CASE_STATUS_LABELS,
  type AllCasesRow,
  type CaseReadStatus,
  type CaseSortKey,
} from '@/components/cases/all-cases-table'
import { CaseFormDialog } from '@/components/cases/case-form-dialog'
import { isManager, requireMember } from '@/lib/auth/session'
import { shownStatus } from '@/lib/documents/running'
import { cn } from '@/lib/utils'

export const metadata = { title: 'Cases' }

const LIMIT = 500
const SORT_KEYS = ['case', 'client', 'documents', 'status', 'added'] as const
const STATUSES = ['reading', 'failed', 'read', 'empty'] as const
const STATUS_ORDER: Record<CaseReadStatus, number> = { failed: 0, reading: 1, read: 2, empty: 3 }

type Search = { q?: string | string[]; sort?: string | string[]; dir?: string | string[]; status?: string | string[] }

function caseStatus(statuses: string[]): CaseReadStatus {
  if (statuses.length === 0) return 'empty'
  if (statuses.includes('failed')) return 'failed'
  if (statuses.some((s) => s === 'pending' || s === 'running')) return 'reading'
  return 'read'
}

function compare(a: AllCasesRow, b: AllCasesRow, key: CaseSortKey) {
  switch (key) {
    case 'case':
      return a.caseRef.localeCompare(b.caseRef, undefined, { numeric: true, sensitivity: 'base' })
    case 'client':
      return a.clientName.localeCompare(b.clientName, undefined, { sensitivity: 'base' })
    case 'documents':
      return a.documentCount - b.documentCount
    case 'status':
      return STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
    case 'added':
      return a.createdAt.localeCompare(b.createdAt)
  }
}

export default async function CasesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { supabase, membership } = await requireMember()
  const raw = await searchParams
  const term = (typeof raw.q === 'string' ? raw.q : '').trim().slice(0, 100)
  const statusFilter = (STATUSES as readonly string[]).includes(raw.status as string) ? (raw.status as CaseReadStatus) : null
  const { key: sortKey, dir } = parseSort(raw.sort, raw.dir, SORT_KEYS, { key: 'added', dir: 'desc' })

  let query = supabase
    .from('cases')
    .select(
      'id, case_ref, client_id, created_at, clients(legal_entity_name), projects(project_ref), client_documents(extraction_status, extracted_at, created_at)',
    )
    .order('created_at', { ascending: false })
    .limit(LIMIT)

  if (term) {
    const pattern = `%${term.replace(/[%_,()\\"]/g, ' ')}%`
    const [{ data: clients }, { data: projects }] = await Promise.all([
      supabase.from('clients').select('id').ilike('legal_entity_name', pattern).limit(100),
      supabase.from('projects').select('id').ilike('project_ref', pattern).limit(100),
    ])
    const filters = [`case_ref.ilike.${pattern}`]
    if (clients?.length) filters.push(`client_id.in.(${clients.map((c) => c.id).join(',')})`)
    if (projects?.length) filters.push(`project_id.in.(${projects.map((p) => p.id).join(',')})`)
    query = query.or(filters.join(','))
  }

  const [{ data: cases, error }, { data: clientOptions }, { data: projectOptions }] = await Promise.all([
    query,
    supabase.from('clients').select('id, legal_entity_name').order('legal_entity_name').limit(1000),
    supabase.from('projects').select('id, project_ref, client_id').order('project_ref').limit(2000),
  ])
  if (error) throw new Error(`Could not load cases: ${error.message}`)

  const all: AllCasesRow[] = cases.map((c) => {
    const docs = (c.client_documents as unknown as { extraction_status: string; extracted_at: string | null; created_at: string }[]) ?? []
    return {
      id: c.id,
      caseRef: c.case_ref,
      clientId: c.client_id,
      clientName: (c.clients as unknown as { legal_entity_name: string } | null)?.legal_entity_name ?? '—',
      projectRef: (c.projects as unknown as { project_ref: string } | null)?.project_ref ?? null,
      documentCount: docs.length,
      // A read that stopped or never started counts as failed, so the case is not shown as reading forever.
      status: caseStatus(docs.map((d) => shownStatus(d.extraction_status, d.extracted_at, null, d.created_at).status)),
      createdAt: c.created_at,
    }
  })

  const counts = { reading: 0, failed: 0, read: 0, empty: 0 } satisfies Record<CaseReadStatus, number>
  for (const row of all) counts[row.status] += 1

  const rows = (statusFilter ? all.filter((r) => r.status === statusFilter) : all)
    .slice()
    .sort((a, b) => (dir === 'asc' ? 1 : -1) * compare(a, b, sortKey))

  const hrefFor = (status: CaseReadStatus | null) => {
    const params = new URLSearchParams()
    if (term) params.set('q', term)
    if (status) params.set('status', status)
    if (raw.sort) params.set('sort', sortKey)
    if (raw.dir) params.set('dir', dir)
    const search = params.toString()
    return search ? `/dashboard/cases?${search}` : '/dashboard/cases'
  }

  const chips: { status: CaseReadStatus | null; label: string; count: number }[] = [
    { status: null, label: 'All', count: all.length },
    ...STATUSES.filter((s) => counts[s] > 0 || s === statusFilter).map((s) => ({
      status: s,
      label: CASE_STATUS_LABELS[s],
      count: counts[s],
    })),
  ]

  return (
    <>
      <PageHeader
        title="Cases"
        description="Every case across your clients"
        actions={
          clientOptions?.length ? (
            <CaseFormDialog mode="create" clientId="" clients={clientOptions} projects={projectOptions ?? []} />
          ) : null
        }
      />
      <div className="flex flex-col gap-4 px-6 py-6 lg:px-10">
        <SearchForm
          path="/dashboard/cases"
          label="Search cases"
          placeholder="Search by case, client or project"
          initialQuery={term}
        />
        <nav aria-label="Filter cases by status" className="flex flex-wrap gap-2">
          {chips.map((chip) => {
            const active = chip.status === statusFilter
            return (
              <Link
                key={chip.label}
                href={hrefFor(chip.status)}
                replace
                aria-current={active ? 'true' : undefined}
                className={cn(
                  'inline-flex min-h-9 items-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors',
                  active
                    ? 'border-brand bg-brand text-brand-foreground'
                    : 'border-border bg-card text-foreground hover:bg-brand-muted',
                )}
              >
                {chip.label}
                <span className={cn('text-xs', active ? 'text-brand-foreground/80' : 'text-muted-foreground')}>{chip.count}</span>
              </Link>
            )
          })}
        </nav>
        <AllCasesTable
          searching={term !== '' || statusFilter !== null}
          canDelete={isManager(membership.role)}
          cases={rows}
          sort={sortKey}
          dir={dir}
          params={{ q: term || undefined, status: statusFilter ?? undefined }}
        />
        {cases.length === LIMIT ? (
          <p className="text-sm text-muted-foreground">Showing the newest {LIMIT} cases. Search to find older ones.</p>
        ) : null}
      </div>
    </>
  )
}
