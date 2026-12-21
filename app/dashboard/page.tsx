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
    .select('id, first_name, last_name, email, reference, date_of_birth, updated_at, client_documents(count)')
    .order('last_name')
    .order('first_name')
    .limit(500)

  if (term) {
    const safe = term.replace(/[%_,()\\]/g, ' ')
    query = query.or(`first_name.ilike.%${safe}%,last_name.ilike.%${safe}%,email.ilike.%${safe}%,reference.ilike.%${safe}%`)
  }

  const { data: clients } = await query

  return (
    <>
      <PageHeader
        title="Clients"
        description="Everyone your firm holds an investment file for."
        actions={<ClientFormDialog mode="create" />}
      />
      <div className="flex flex-col gap-4 px-6 py-6 lg:px-10">
        <ClientsTable
          initialQuery={term}
          clients={(clients ?? []).map((c) => ({
            id: c.id,
            name: `${c.first_name} ${c.last_name}`,
            email: c.email,
            reference: c.reference,
            dateOfBirth: c.date_of_birth,
            updatedAt: c.updated_at,
            documentCount: (c.client_documents as unknown as { count: number }[])?.[0]?.count ?? 0,
          }))}
        />
      </div>
    </>
  )
}
