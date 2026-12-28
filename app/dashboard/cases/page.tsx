import { PageHeader } from '@/components/app/page-header'
import { SearchForm } from '@/components/app/search-form'
import { parseSort } from '@/components/app/sort-header'
import {
  AllCasesTable,
  CASE_STATUS_LABELS,
  SHEET_LABELS,
  type AllCasesRow,
  type CaseReadStatus,
  type CaseSortKey,
} from '@/components/cases/all-cases-table'
import { CaseFormDialog } from '@/components/cases/case-form-dialog'
import { FilterChips } from '@/components/cases/filter-chips'
import type { SheetState } from '@/components/cases/iaat-callout'
import { ProjectFilter, type ProjectFilterGroup } from '@/components/cases/project-filter'
import { isManager, requireMember } from '@/lib/auth/session'
import { shownStatus } from '@/lib/documents/running'
import { isSheetRunning } from '@/lib/iaat/running'

export const metadata = { title: 'Cases' }

const LIMIT = 500
const SORT_KEYS = ['case', 'client', 'documents', 'status', 'sheet', 'added'] as const
const STATUSES = ['reading', 'failed', 'read', 'empty'] as const
const STATUS_ORDER: Record<CaseReadStatus, number> = { failed: 0, reading: 1, read: 2, empty: 3 }
const SHEETS = ['done', 'running', 'failed', 'none'] as const
const SHEET_ORDER: Record<SheetState, number> = { failed: 0, running: 1, done: 2, none: 3 }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Search = {
  q?: string | string[]
  sort?: string | string[]
  dir?: string | string[]
  status?: string | string[]
  sheet?: string | string[]
  project?: string | string[]
}

type CaseExtraction = { status: string; started_at: string | null }

function caseSheet(extraction: CaseExtraction | CaseExtraction[] | null): SheetState {
  const row = Array.isArray(extraction) ? extraction[0] : extraction
  if (!row) return 'none'
  if (isSheetRunning(row.status, row.started_at)) return 'running'
  return row.status === 'done' ? 'done' : 'failed'
}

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
    case 'sheet':
      return SHEET_ORDER[a.sheet] - SHEET_ORDER[b.sheet]
    case 'added':
      return a.createdAt.localeCompare(b.createdAt)
  }
}

export default async function CasesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { supabase, membership } = await requireMember()
  const raw = await searchParams
  const term = (typeof raw.q === 'string' ? raw.q : '').trim().slice(0, 100)
  const statusFilter = (STATUSES as readonly string[]).includes(raw.status as string) ? (raw.status as CaseReadStatus) : null
  const sheetFilter = (SHEETS as readonly string[]).includes(raw.sheet as string) ? (raw.sheet as SheetState) : null
  const projectParam = typeof raw.project === 'string' ? raw.project : ''
  const projectFilter = projectParam === 'none' || UUID.test(projectParam) ? projectParam : null
  const { key: sortKey, dir } = parseSort(raw.sort, raw.dir, SORT_KEYS, { key: 'added', dir: 'desc' })

  let query = supabase
    .from('cases')
    .select(
      'id, case_ref, client_id, created_at, clients(legal_entity_name), projects(project_ref), client_documents(extraction_status, extracted_at, created_at), case_extractions(status, started_at)',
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

  if (projectFilter === 'none') query = query.is('project_id', null)
  else if (projectFilter) query = query.eq('project_id', projectFilter)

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
      sheet: caseSheet(c.case_extractions as unknown as CaseExtraction | CaseExtraction[] | null),
      createdAt: c.created_at,
    }
  })

  // Each group's counts respect the other group's filter, so a number always matches what a click shows.
  const statusPool = sheetFilter ? all.filter((r) => r.sheet === sheetFilter) : all
  const sheetPool = statusFilter ? all.filter((r) => r.status === statusFilter) : all
  const counts = { reading: 0, failed: 0, read: 0, empty: 0 } satisfies Record<CaseReadStatus, number>
  for (const row of statusPool) counts[row.status] += 1
  const sheetCounts = { none: 0, running: 0, failed: 0, done: 0 } satisfies Record<SheetState, number>
  for (const row of sheetPool) sheetCounts[row.sheet] += 1

  const rows = all
    .filter((r) => (statusFilter ? r.status === statusFilter : true) && (sheetFilter ? r.sheet === sheetFilter : true))
    .sort((a, b) => (dir === 'asc' ? 1 : -1) * compare(a, b, sortKey))

  const hrefFor = (next: { status?: CaseReadStatus | null; sheet?: SheetState | null }) => {
    const status = next.status === undefined ? statusFilter : next.status
    const sheet = next.sheet === undefined ? sheetFilter : next.sheet
    const params = new URLSearchParams()
    if (term) params.set('q', term)
    if (status) params.set('status', status)
    if (sheet) params.set('sheet', sheet)
    if (projectFilter) params.set('project', projectFilter)
    if (raw.sort) params.set('sort', sortKey)
    if (raw.dir) params.set('dir', dir)
    const search = params.toString()
    return search ? `/dashboard/cases?${search}` : '/dashboard/cases'
  }

  const statusChips: { value: CaseReadStatus | null; label: string; count: number }[] = [
    { value: null, label: 'All', count: statusPool.length },
    ...STATUSES.filter((s) => counts[s] > 0 || s === statusFilter).map((s) => ({
      value: s,
      label: CASE_STATUS_LABELS[s],
      count: counts[s],
    })),
  ]
  const sheetChips: { value: SheetState | null; label: string; count: number }[] = [
    { value: null, label: 'All', count: sheetPool.length },
    ...SHEETS.filter((s) => sheetCounts[s] > 0 || s === sheetFilter).map((s) => ({
      value: s,
      label: SHEET_LABELS[s],
      count: sheetCounts[s],
    })),
  ]

  const clientNames = new Map((clientOptions ?? []).map((c) => [c.id, c.legal_entity_name]))
  const projectLabels = new Map<string, string>()
  const groupsByClient = new Map<string, ProjectFilterGroup>()
  for (const p of projectOptions ?? []) {
    const clientName = clientNames.get(p.client_id) ?? 'Other'
    projectLabels.set(p.id, `${p.project_ref} · ${clientName}`)
    const group: ProjectFilterGroup = groupsByClient.get(p.client_id) ?? { clientName, projects: [] }
    group.projects.push({ id: p.id, ref: p.project_ref })
    groupsByClient.set(p.client_id, group)
  }
  const projectGroups = [...groupsByClient.values()].sort((a, b) =>
    a.clientName.localeCompare(b.clientName, undefined, { sensitivity: 'base' }),
  )
  const projectUnknown = projectFilter !== null && projectFilter !== 'none' && !projectLabels.has(projectFilter)
  const projectLabel =
    projectFilter === null
      ? 'All projects'
      : projectFilter === 'none'
        ? 'No project'
        : (projectLabels.get(projectFilter) ?? 'Project not found')
  const showProjectFilter = (projectOptions?.length ?? 0) > 0 || projectFilter !== null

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
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <FilterChips
              heading="Documents read"
              chips={statusChips.map((c) => ({
                label: c.label,
                count: c.count,
                href: hrefFor({ status: c.value }),
                active: c.value === statusFilter,
              }))}
            />
            <FilterChips
              heading="Assessment"
              chips={sheetChips.map((c) => ({
                label: c.label,
                count: c.count,
                href: hrefFor({ sheet: c.value }),
                active: c.value === sheetFilter,
              }))}
            />
          </div>
          {showProjectFilter ? (
            <ProjectFilter
              path="/dashboard/cases"
              params={{
                q: term || undefined,
                status: statusFilter ?? undefined,
                sheet: sheetFilter ?? undefined,
                sort: raw.sort ? sortKey : undefined,
                dir: raw.dir ? dir : undefined,
              }}
              value={projectFilter ?? 'all'}
              currentLabel={projectLabel}
              groups={projectGroups}
              unknown={projectUnknown}
            />
          ) : null}
        </div>
        <AllCasesTable
          searching={term !== '' || statusFilter !== null || sheetFilter !== null || projectFilter !== null}
          canDelete={isManager(membership.role)}
          cases={rows}
          sort={sortKey}
          dir={dir}
          params={{
            q: term || undefined,
            status: statusFilter ?? undefined,
            sheet: sheetFilter ?? undefined,
            project: projectFilter ?? undefined,
          }}
        />
        {cases.length === LIMIT ? (
          <p className="text-sm text-muted-foreground">Showing the newest {LIMIT} cases. Search to find older ones.</p>
        ) : null}
      </div>
    </>
  )
}
