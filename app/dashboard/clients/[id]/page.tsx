import Link from 'next/link'
import { notFound } from 'next/navigation'
import { z } from 'zod'
import { ChevronLeft } from 'lucide-react'
import { PageHeader } from '@/components/app/page-header'
import { ClientFormDialog } from '@/components/clients/client-form-dialog'
import { DeleteClientButton } from '@/components/clients/delete-client-button'
import { DocumentsList } from '@/components/documents/documents-list'
import { DocumentUploader } from '@/components/documents/document-uploader'
import { isManager, requireMember } from '@/lib/auth/session'
import { formatDate } from '@/lib/format'

export const metadata = { title: 'Client' }

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) notFound()
  const { supabase, membership } = await requireMember()

  const [{ data: client }, { data: documents }] = await Promise.all([
    supabase
      .from('clients')
      .select('id, first_name, last_name, email, phone, date_of_birth, reference, notes, created_at')
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('client_documents')
      .select('id, name, mime_type, size_bytes, extraction_status, extraction_error, data_points, created_at')
      .eq('client_id', id)
      .order('created_at', { ascending: false }),
  ])
  if (!client) notFound()

  const details = [
    { label: 'Email', value: client.email },
    { label: 'Phone', value: client.phone },
    { label: 'Date of birth', value: client.date_of_birth ? formatDate(client.date_of_birth) : null },
    { label: 'Reference', value: client.reference },
    { label: 'Client since', value: formatDate(client.created_at) },
  ]

  return (
    <>
      <PageHeader
        eyebrow={
          <Link href="/dashboard" className="inline-flex items-center gap-1 hover:text-foreground">
            <ChevronLeft className="size-4" aria-hidden="true" />
            Clients
          </Link>
        }
        title={`${client.first_name} ${client.last_name}`}
        actions={
          <>
            <ClientFormDialog mode="edit" initial={client} />
            {isManager(membership.role) ? <DeleteClientButton id={client.id} name={`${client.first_name} ${client.last_name}`} /> : null}
          </>
        }
      />
      <div className="flex flex-col gap-8 px-6 py-6 lg:flex-row lg:items-start lg:px-10">
        <section aria-labelledby="details-heading" className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5 lg:w-80 lg:shrink-0">
          <h2 id="details-heading" className="font-serif text-lg font-semibold text-brand">
            Details
          </h2>
          <dl className="flex flex-col gap-3 text-sm">
            {details.map((d) => (
              <div key={d.label} className="flex flex-col gap-0.5">
                <dt className="text-xs uppercase tracking-wide text-muted-foreground">{d.label}</dt>
                <dd className="break-words">{d.value || '—'}</dd>
              </div>
            ))}
          </dl>
          {client.notes ? (
            <div className="flex flex-col gap-1 border-t border-border pt-4 text-sm">
              <h3 className="text-xs uppercase tracking-wide text-muted-foreground">Notes</h3>
              <p className="whitespace-pre-wrap leading-relaxed">{client.notes}</p>
            </div>
          ) : null}
        </section>

        <section aria-labelledby="documents-heading" className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="documents-heading" className="font-serif text-lg font-semibold text-brand">
              Documents
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Upload fact finds, suitability letters, statements and illustrations. Each one is read by Claude for key data points that you can then check and correct.
            </p>
          </div>
          <DocumentUploader clientId={client.id} companyId={membership.companyId} />
          <DocumentsList
            clientId={client.id}
            documents={(documents ?? []).map((d) => ({
              id: d.id,
              name: d.name,
              mimeType: d.mime_type,
              sizeBytes: d.size_bytes,
              status: d.extraction_status as 'pending' | 'running' | 'done' | 'failed',
              error: d.extraction_error,
              foundCount: Object.values((d.data_points ?? {}) as Record<string, { value: string | null }>).filter((p) => p?.value).length,
              createdAt: d.created_at,
            }))}
          />
        </section>
      </div>
    </>
  )
}
