import { notFound } from 'next/navigation'
import { z } from 'zod'
import { Breadcrumbs } from '@/components/app/breadcrumbs'
import { PageHeader } from '@/components/app/page-header'
import { CaseFormDialog } from '@/components/cases/case-form-dialog'
import { ProjectCaseGroups } from '@/components/cases/project-case-groups'
import { ProjectFormDialog } from '@/components/cases/project-form-dialog'
import { ClientFormDialog } from '@/components/clients/client-form-dialog'
import { ClientMoreMenu } from '@/components/clients/delete-client-button'
import { isManager, requireMember } from '@/lib/auth/session'
import { caseReadStatus, caseSheet, type CaseDocumentStatus, type CaseExtraction } from '@/lib/cases/summary'
import { getFormatters } from '@/lib/auth/profile'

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
      .select('id, case_ref, project_id, created_at, case_extractions(status, started_at)')
      .eq('client_id', id)
      .order('created_at', { ascending: false }),
    supabase.from('client_documents').select('case_id, extraction_status, extracted_at, created_at').eq('client_id', id),
  ])
  if (!client) notFound()

  const docsByCase = new Map<string, CaseDocumentStatus[]>()
  for (const d of docs ?? []) docsByCase.set(d.case_id, [...(docsByCase.get(d.case_id) ?? []), d])

  const details: { label: string; value: React.ReactNode }[] = [
    { label: 'Client reference number', value: client.reference },
    { label: 'Company number', value: client.company_number },
    { label: 'Client since', value: (await getFormatters()).formatDate(client.created_at) },
    {
      label: 'Registered address',
      value: client.registered_address ? <span className="whitespace-pre-line">{client.registered_address}</span> : null,
    },
    { label: 'Primary contact', value: contact(client.primary_contact_name, client.primary_contact_email) },
    { label: 'Secondary contact', value: contact(client.secondary_contact_name, client.secondary_contact_email) },
  ]

  return (
    <>
      <PageHeader
        eyebrow={<Breadcrumbs items={[{ label: 'Clients', href: '/dashboard' }]} />}
        title={client.legal_entity_name}
        actions={
          <>
            <ClientFormDialog mode="edit" initial={client} />
            {isManager(membership.role) ? <ClientMoreMenu id={client.id} name={client.legal_entity_name} /> : null}
          </>
        }
      />
      <div className="flex flex-col gap-8 px-6 py-6 lg:px-10">
        <section aria-labelledby="details-heading" className="flex flex-col gap-5 rounded-lg border border-border bg-card p-5 sm:p-6">
          <h2 id="details-heading" className="font-serif text-lg font-semibold text-brand">
            Client details
          </h2>
          <dl className="grid gap-x-8 gap-y-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {details.map((d) => (
              <div key={d.label} className="flex min-w-0 flex-col gap-1">
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{d.label}</dt>
                <dd className="break-words leading-relaxed">{d.value || <span className="text-muted-foreground">Not provided</span>}</dd>
              </div>
            ))}
          </dl>
          {client.notes ? (
            <div className="flex flex-col gap-1 border-t border-border pt-5 text-sm">
              <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Notes</h3>
              <p className="max-w-3xl whitespace-pre-wrap leading-relaxed">{client.notes}</p>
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
            cases={(cases ?? []).map((c) => {
              const caseDocs = docsByCase.get(c.id) ?? []
              return {
                id: c.id,
                caseRef: c.case_ref,
                projectId: c.project_id,
                documentCount: caseDocs.length,
                status: caseReadStatus(caseDocs),
                sheet: caseSheet(c.case_extractions as unknown as CaseExtraction | CaseExtraction[] | null),
                createdAt: c.created_at,
              }
            })}
          />
        </section>
      </div>
    </>
  )
}
