import { PageHeader } from '@/components/app/page-header'
import { ClientFormDialog } from '@/components/clients/client-form-dialog'
import { ClientsTable } from '@/components/clients/clients-table'
import { requireMember } from '@/lib/auth/session'

export const metadata = { title: 'Clients' }

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { supabase } = await requireMember()
  const { q } = await searchParams
  const term = (q ?? '').trim().slice(0, 100)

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

  const { data: clients } = await query

  return (
    <>
      <PageHeader
        title="Clients"
        description="Corporate client list"
        actions={<ClientFormDialog mode="create" />}
      />
      <div className="flex flex-col gap-4 px-6 py-6 lg:px-10">
        <ClientsTable
          initialQuery={term}
          clients={(clients ?? []).map((c) => ({
            id: c.id,
            name: c.legal_entity_name,
            companyNumber: c.company_number,
            reference: c.reference,
            primaryContact: [c.primary_contact_name, c.primary_contact_email].filter(Boolean).join(' · ') || null,
            updatedAt: c.updated_at,
            projectCount: (c.projects as unknown as { count: number }[])?.[0]?.count ?? 0,
            caseCount: (c.cases as unknown as { count: number }[])?.[0]?.count ?? 0,
          }))}
        />
      </div>
    </>
  )
}
