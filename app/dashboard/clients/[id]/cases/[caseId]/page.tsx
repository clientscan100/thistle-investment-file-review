import Link from 'next/link'
import { notFound } from 'next/navigation'
import { z } from 'zod'
import { ChevronLeft } from 'lucide-react'
import { PageHeader } from '@/components/app/page-header'
import { CaseFormDialog } from '@/components/cases/case-form-dialog'
import { DeleteCaseButton } from '@/components/cases/delete-case-button'
import { DocumentsList } from '@/components/documents/documents-list'
import { DocumentUploader } from '@/components/documents/document-uploader'
import { isManager, requireMember } from '@/lib/auth/session'

export const metadata = { title: 'Case' }

export default async function CasePage({ params }: { params: Promise<{ id: string; caseId: string }> }) {
  const { id, caseId } = await params
  if (!z.string().uuid().safeParse(id).success || !z.string().uuid().safeParse(caseId).success) notFound()
  const { supabase, membership } = await requireMember()

  const [{ data: kase }, { data: client }, { data: projects }, { data: documents }] = await Promise.all([
    supabase.from('cases').select('id, case_ref, project_id').eq('id', caseId).eq('client_id', id).maybeSingle(),
    supabase.from('clients').select('legal_entity_name').eq('id', id).maybeSingle(),
    supabase.from('projects').select('id, project_ref').eq('client_id', id).order('project_ref'),
    supabase
      .from('client_documents')
      .select('id, name, mime_type, size_bytes, extraction_status, extraction_error, content_markdown, content_truncated, created_at, overall_confidence, gap_count')
      .eq('case_id', caseId)
      .order('created_at', { ascending: false }),
  ])
  if (!kase || !client) notFound()
  const project = projects?.find((p) => p.id === kase.project_id)

  return (
    <>
      <PageHeader
        eyebrow={
          <Link href={`/dashboard/clients/${id}`} className="inline-flex items-center gap-1 hover:text-foreground">
            <ChevronLeft className="size-4" aria-hidden="true" />
            {client.legal_entity_name}
          </Link>
        }
        title={`Case ${kase.case_ref}`}
        description={project ? `Project: ${project.project_ref}` : 'No project'}
        actions={
          <>
            <CaseFormDialog mode="edit" clientId={id} projects={projects ?? []} initial={kase} />
            {isManager(membership.role) ? <DeleteCaseButton id={kase.id} caseRef={kase.case_ref} /> : null}
          </>
        }
      />
      <div className="flex flex-col gap-4 px-6 py-6 lg:px-10">
        <section aria-labelledby="documents-heading" className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="documents-heading" className="font-serif text-lg font-semibold text-brand">
              Documents
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Drag and drop files to upload them. All of the content in each file is read and extracted.
            </p>
          </div>
          <DocumentUploader clientId={id} caseId={caseId} companyId={membership.companyId} />
          <DocumentsList
            clientId={id}
            caseId={caseId}
            documents={(documents ?? []).map((d) => ({
              id: d.id,
              name: d.name,
              mimeType: d.mime_type,
              sizeBytes: d.size_bytes,
              status: d.extraction_status as 'pending' | 'running' | 'done' | 'failed',
              error: d.extraction_error,
              characterCount: d.content_markdown?.length ?? 0,
              truncated: d.content_truncated,
              confidence: d.overall_confidence,
              gapCount: d.gap_count,
              createdAt: d.created_at,
            }))}
          />
        </section>
      </div>
    </>
  )
}
