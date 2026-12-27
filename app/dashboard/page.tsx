import { PageHeader } from '@/components/app/page-header'
import { parseSort } from '@/components/app/sort-header'
import { AttentionStrip } from '@/components/clients/attention-strip'
import { ClientFormDialog } from '@/components/clients/client-form-dialog'
import { getAttention } from '@/lib/attention'
import { ClientsTable } from '@/components/clients/clients-table'
import { requireMember } from '@/lib/auth/session'

export const metadata = { title: 'Clients' }

const SORT_KEYS = ['name', 'projects', 'cases', 'updated'] as const

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; sort?: string; dir?: string }>
}) {
  const { supabase } = await requireMember()
  const { q, sort, dir: rawDir } = await searchParams
  const term = (q ?? '').trim().slice(0, 100)
  const { key: sortKey, dir } = parseSort(sort, rawDir, SORT_KEYS, { key: 'name', dir: 'asc' })

  let query = supabase
    .from('clients')
    .select(
      'id, legal_entity_name, company_number, reference, primary_contact_name, primary_contact_email, updated_at, projects(count), cases(count)',
    )
    .order('legal_entity_name')
    .limit(500)

  if (term) {
    const safe = term.replace(/[%_,()\\]/g, ' ')
    query = query.or(
      [
        `legal_entity_name.ilike.%${safe}%`,
        `company_number.ilike.%${safe}%`,
        `reference.ilike.%${safe}%`,
        `primary_contact_name.ilike.%${safe}%`,
        `primary_contact_email.ilike.%${safe}%`,
        `secondary_contact_name.ilike.%${safe}%`,
        `secondary_contact_email.ilike.%${safe}%`,
      ].join(','),
    )
  }

  const [{ data: found }, attention] = await Promise.all([query, getAttention(supabase)])

  const rows = (found ?? []).map((c) => ({
    id: c.id,
    name: c.legal_entity_name,
    companyNumber: c.company_number,
    reference: c.reference,
    primaryContact: [c.primary_contact_name, c.primary_contact_email].filter(Boolean).join(' · ') || null,
    updatedAt: c.updated_at,
    projectCount: (c.projects as unknown as { count: number }[])?.[0]?.count ?? 0,
    caseCount: (c.cases as unknown as { count: number }[])?.[0]?.count ?? 0,
  }))
  const factor = dir === 'asc' ? 1 : -1
  rows.sort((a, b) => {
    switch (sortKey) {
      case 'projects':
        return factor * (a.projectCount - b.projectCount)
      case 'cases':
        return factor * (a.caseCount - b.caseCount)
      case 'updated':
        return factor * a.updatedAt.localeCompare(b.updatedAt)
      default:
        return factor * a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    }
  })

  return (
    <>
      <PageHeader
        title="Clients"
        description="Corporate client list"
        actions={<ClientFormDialog mode="create" />}
      />
      <div className="flex flex-col gap-4 px-6 py-6 lg:px-10">
        {term ? null : <AttentionStrip attention={attention} />}
        <ClientsTable
          initialQuery={term}
          clients={rows}
          sort={sortKey}
          dir={dir}
        />
      </div>
    </>
  )
}
