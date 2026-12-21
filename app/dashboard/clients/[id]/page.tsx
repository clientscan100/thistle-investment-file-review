import Link from 'next/link'
import { notFound } from 'next/navigation'
import { z } from 'zod'
import { ChevronLeft } from 'lucide-react'
import { PageHeader } from '@/components/app/page-header'
import { CaseFormDialog } from '@/components/cases/case-form-dialog'
import { ProjectCaseGroups } from '@/components/cases/project-case-groups'
import { ProjectFormDialog } from '@/components/cases/project-form-dialog'
import { ClientFormDialog } from '@/components/clients/client-form-dialog'
import { DeleteClientButton } from '@/components/clients/delete-client-button'
import { isManager, requireMember } from '@/lib/auth/session'
import { formatDate } from '@/lib/format'

export const metadata = { title: 'Client' }

function contact(name: string | null, email: string | null) {
  if (!name && !email) return null
  return (
    <span className="flex flex-col">
      {name ? <span>{name}</span> : null}
      {email ? (
        <a href={`mailto:${email}`} className="text-brand hover:underline">
          {email}
        </a>
      ) : null}
    </span>
  )
}

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) notFound()
  const { supabase, membership } = await requireMember()

  const [{ data: client }, { data: projects }, { data: cases }, { data: docs }] = await Promise.all([
    supabase
      .from('clients')
      .select(
        'id, legal_entity_name, registered_address, company_number, reference, primary_contact_name, primary_contact_email, secondary_contact_name, secondary_contact_email, notes, created_at',
      )
      .eq('id', id)
      .maybeSingle(),
    supabase.from('projects').select('id, project_ref').eq('client_id', id).order('project_ref'),
    supabase
      .from('cases')
      .select('id, case_ref, project_id, created_at')
      .eq('client_id', id)
      .order('created_at', { ascending: false }),
    supabase.from('client_documents').select('case_id').eq('client_id', id),
  ])
  if (!client) notFound()

  const counts = new Map<string, number>()
  for (const d of docs ?? []) counts.set(d.case_id, (counts.get(d.case_id) ?? 0) + 1)

  const details: { label: string; value: React.ReactNode }[] = [
    { label: 'Client reference number', value: client.reference },
    { label: 'Company number', value: client.company_number },
    {
      label: 'Registered address',
      value: client.registered_address ? <span className="whitespace-pre-line">{client.registered_address}</span> : null,
    },
    { label: 'Primary contact', value: contact(client.primary_contact_name, client.primary_contact_email) },
    { label: 'Secondary contact', value: contact(client.secondary_contact_name, client.secondary_contact_email) },
    { label: 'Client since', value: formatDate(client.created_at) },
  ]

  return (
    <>
      <PageHeader
        eyebrow={
          <Link href="/dashboard" className="inline-flex items-center gap-1 hover:text-foreground">
            <ChevronLeft className="size-4" aria-hidden="true" />
            Corporate client list
          </Link>
        }
        title={client.legal_entity_name}
        actions={
          <>
            <ClientFormDialog mode="edit" initial={client} />
            {isManager(membership.role) ? <DeleteClientButton id={client.id} name={client.legal_entity_name} /> : null}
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

        <section aria-labelledby="cases-heading" className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h2 id="cases-heading" className="font-serif text-lg font-semibold text-brand">
                Projects and cases
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Group related cases under a project. Open a case to upload and read its documents.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ProjectFormDialog mode="create" clientId={client.id} />
              <CaseFormDialog mode="create" clientId={client.id} projects={projects ?? []} />
            </div>
          </div>
          <ProjectCaseGroups
            clientId={client.id}
            projects={projects ?? []}
            canDelete={isManager(membership.role)}
            cases={(cases ?? []).map((c) => ({
              id: c.id,
              caseRef: c.case_ref,
              projectId: c.project_id,
              documentCount: counts.get(c.id) ?? 0,
              createdAt: c.created_at,
            }))}
          />
        </section>
      </div>
    </>
  )
}
