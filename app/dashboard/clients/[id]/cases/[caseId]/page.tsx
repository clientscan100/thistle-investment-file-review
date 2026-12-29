import { notFound } from 'next/navigation'
import { z } from 'zod'
import { Breadcrumbs } from '@/components/app/breadcrumbs'
import { PageHeader } from '@/components/app/page-header'
import { CaseFormDialog } from '@/components/cases/case-form-dialog'
import { CaseMoreMenu } from '@/components/cases/delete-case-button'
import { IaatCallout, type SheetState } from '@/components/cases/iaat-callout'
import { DocumentsList } from '@/components/documents/documents-list'
import { DocumentUploader } from '@/components/documents/document-uploader'
import type { ExtractionStatus } from '@/components/documents/extraction-status-badge'
import type { ExtractionProgress } from '@/lib/documents/progress'
import { parseOpenChecks } from '@/lib/documents/report'
import { shownStatus } from '@/lib/documents/running'
import { isManager, requireMember } from '@/lib/auth/session'
import { getFormatters } from '@/lib/auth/profile'
import { isSheetRunning } from '@/lib/iaat/running'
import { loadReviews } from '@/lib/iaat/load'
import { assessmentReviewCounts } from '@/lib/iaat/summary-sheet'

export const metadata = { title: 'Case' }

export default async function CasePage({ params }: { params: Promise<{ id: string; caseId: string }> }) {
  const { id, caseId } = await params
  if (!z.string().uuid().safeParse(id).success || !z.string().uuid().safeParse(caseId).success) notFound()
  const { supabase, membership } = await requireMember()

  const [{ data: kase }, { data: client }, { data: projects }, { data: rawDocuments }, { data: sheetRow }] = await Promise.all([
    supabase.from('cases').select('id, case_ref, project_id').eq('id', caseId).eq('client_id', id).maybeSingle(),
    supabase.from('clients').select('legal_entity_name').eq('id', id).maybeSingle(),
    supabase.from('projects').select('id, project_ref').eq('client_id', id).order('project_ref'),
    supabase
      .from('client_documents')
      .select('id, name, mime_type, size_bytes, extraction_status, extraction_progress, extraction_error, extracted_at, content_chars, content_truncated, created_at, gap_count, open_checks, extracted_count:extraction_report->stats->>blocks')
      .eq('case_id', caseId)
      .order('created_at', { ascending: false }),
    supabase.from('case_extractions').select('status, started_at, finished_at, result').eq('case_id', caseId).maybeSingle(),
  ])
  if (!kase || !client) notFound()

  let sheet: SheetState = 'none'
  if (sheetRow) {
    if (isSheetRunning(sheetRow.status, sheetRow.started_at)) sheet = 'running'
    else if (sheetRow.status === 'done') sheet = 'done'
    else sheet = 'failed'
  }
  const filledAt = sheet === 'done' && sheetRow?.finished_at ? (await getFormatters()).formatDateTime(sheetRow.finished_at) : null
  const documents = (rawDocuments ?? []).map((d) => {
    const shown = shownStatus(d.extraction_status, d.extracted_at, d.extraction_error, d.created_at)
    return { ...d, extraction_status: shown.status, extraction_error: shown.error }
  })
  const readDocuments = documents.filter((d) => d.extraction_status === 'done')
  const flaggedDocuments = readDocuments.filter((d) => {
    const checks = parseOpenChecks(d.open_checks)
    return Boolean(checks?.mismatch || checks?.image || d.gap_count)
  }).length
  const reviewCounts = sheet === 'done' && sheetRow?.result
    ? assessmentReviewCounts(sheetRow.result, await loadReviews(supabase, caseId, { includeReviewers: false }))
    : null
  const project = projects?.find((p) => p.id === kase.project_id)

  return (
    <>
      <PageHeader
        eyebrow={
          <Breadcrumbs
            items={[
              { label: 'Clients', href: '/dashboard' },
              { label: client.legal_entity_name, href: `/dashboard/clients/${id}` },
              ...(project ? [{ label: project.project_ref }] : []),
            ]}
          />
        }
        label="Case"
        title={kase.case_ref}
        actions={
          <>
            <CaseFormDialog mode="edit" clientId={id} projects={projects ?? []} initial={kase} />
            {isManager(membership.role) ? <CaseMoreMenu id={kase.id} caseRef={kase.case_ref} /> : null}
          </>
        }
      />
      <div className="flex flex-col gap-6 px-6 py-6 lg:px-10">
        <IaatCallout
          caseId={caseId}
          sheet={sheet}
          filledAt={filledAt}
          href={`/dashboard/clients/${id}/cases/${caseId}/iaat`}
          total={documents.length}
          read={readDocuments.length}
          failed={documents.filter((d) => d.extraction_status === 'failed').length}
          flagged={flaggedDocuments}
          canGenerate={readDocuments.some((d) => (d.content_chars ?? 0) > 0)}
          reviewCounts={reviewCounts}
        />
        <section id="case-documents" tabIndex={-1} aria-labelledby="documents-heading" className="flex min-w-0 scroll-mt-6 flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="documents-heading" className="font-serif text-lg font-semibold text-brand">
              Documents
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Drag and drop files to upload them. All of the content in each file is read and extracted.
            </p>
          </div>
          <DocumentUploader
            clientId={id}
            caseId={caseId}
            companyId={membership.companyId}
            statuses={Object.fromEntries((documents ?? []).map((d) => [d.id, d.extraction_status as ExtractionStatus]))}
          />
          <DocumentsList
            clientId={id}
            caseId={caseId}
            documents={(documents ?? []).map((d) => ({
              id: d.id,
              name: d.name,
              mimeType: d.mime_type,
              sizeBytes: d.size_bytes,
              status: d.extraction_status as 'pending' | 'running' | 'done' | 'failed',
              progress: d.extraction_progress as ExtractionProgress | null,
              error: d.extraction_error,
              characterCount: d.content_chars ?? 0,
              truncated: d.content_truncated,
              extractedCount: d.extracted_count === null || d.extracted_count === undefined ? null : Number(d.extracted_count),
              // Worked out by Postgres from the report and the sections the team has already checked.
              toCheck: parseOpenChecks(d.open_checks),
              gapCount: d.gap_count,
              createdAt: d.created_at,
            }))}
          />
        </section>
      </div>
    </>
  )
}
