import { PageHeader } from '@/components/app/page-header'
import { SearchForm } from '@/components/app/search-form'
import { AllCasesTable } from '@/components/cases/all-cases-table'
import { requireMember } from '@/lib/auth/session'

export const metadata = { title: 'Cases' }

const LIMIT = 500

export default async function CasesPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { supabase } = await requireMember()
  const { q } = await searchParams
  const term = (typeof q === 'string' ? q : '').trim().slice(0, 100)

  let query = supabase
    .from('cases')
    .select('id, case_ref, client_id, created_at, clients(legal_entity_name), projects(project_ref), client_documents(count)')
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

  const { data: cases, error } = await query
  if (error) throw new Error(`Could not load cases: ${error.message}`)

  return (
    <>
      <PageHeader title="Cases" description="Every case across your clients, newest first" />
      <div className="flex flex-col gap-4 px-6 py-6 lg:px-10">
        <SearchForm
          path="/dashboard/cases"
          label="Search cases"
          placeholder="Search by case, client or project"
          initialQuery={term}
        />
        <AllCasesTable
          searching={term !== ''}
          cases={cases.map((c) => ({
            id: c.id,
            caseRef: c.case_ref,
            clientId: c.client_id,
            clientName: (c.clients as unknown as { legal_entity_name: string } | null)?.legal_entity_name ?? '—',
            projectRef: (c.projects as unknown as { project_ref: string } | null)?.project_ref ?? null,
            documentCount: (c.client_documents as unknown as { count: number }[])[0]?.count ?? 0,
            createdAt: c.created_at,
          }))}
        />
        {cases.length === LIMIT ? (
          <p className="text-sm text-muted-foreground">Showing the newest {LIMIT} cases. Search to find older ones.</p>
        ) : null}
      </div>
    </>
  )
}
