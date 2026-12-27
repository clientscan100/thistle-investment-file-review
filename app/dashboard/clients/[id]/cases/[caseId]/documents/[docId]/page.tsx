import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { z } from 'zod'
import { Breadcrumbs } from '@/components/app/breadcrumbs'
import { PageHeader } from '@/components/app/page-header'
import { DocumentActions } from '@/components/documents/document-actions'
import { DocumentContent } from '@/components/documents/document-content'
import { DocumentViewerProvider } from '@/components/documents/document-viewer'
import { ExtractionReportView } from '@/components/documents/extraction-report-view'
import { ExtractionStatusBadge } from '@/components/documents/extraction-status-badge'
import { shownStatus } from '@/lib/documents/running'
import { ResultsStepper } from '@/components/documents/results-stepper'
import { Button } from '@/components/ui/button'
import { parseUploadedIds } from '@/lib/documents/results-link'
import type { ExtractionProgress } from '@/lib/documents/progress'
import { parseBlockChecks, type ExtractionReport } from '@/lib/documents/report'
import { requireMember } from '@/lib/auth/session'
import { fileKindLabel } from '@/lib/documents/constants'
import { getFormatters } from '@/lib/auth/profile'
import { formatBytes } from '@/lib/format'

export const metadata = { title: 'Document' }

export default async function DocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; caseId: string; docId: string }>
  searchParams: Promise<{ uploaded?: string | string[] }>
}) {
  const [{ id, caseId, docId }, { uploaded }] = await Promise.all([params, searchParams])
  const uuid = z.string().uuid()
  if (!uuid.safeParse(id).success || !uuid.safeParse(caseId).success || !uuid.safeParse(docId).success) notFound()
  const { supabase } = await requireMember()

  const [{ data: doc }, { data: kase }] = await Promise.all([
    supabase
      .from('client_documents')
      .select(
        'id, name, mime_type, size_bytes, extraction_status, extraction_progress, extraction_error, content_markdown, content_truncated, extracted_at, created_at, extraction_report, block_checks',
      )
      .eq('id', docId)
      .eq('case_id', caseId)
      .eq('client_id', id)
      .maybeSingle(),
    supabase.from('cases').select('case_ref, clients(legal_entity_name), projects(project_ref)').eq('id', caseId).eq('client_id', id).maybeSingle(),
  ])
  if (!doc || !kase) notFound()
  const client = kase.clients as unknown as { legal_entity_name: string } | null
  const project = kase.projects as unknown as { project_ref: string } | null

  const { status, error: extractionError } = shownStatus(doc.extraction_status, doc.extracted_at, doc.extraction_error, doc.created_at)
  // Documents read before the report existed have no report and fall back to plain text.
  const report = (doc.extraction_report as ExtractionReport | null) ?? null

  const caseHref = `/dashboard/clients/${id}/cases/${caseId}`

  return (
    <DocumentViewerProvider documentId={doc.id}>
      <PageHeader
        eyebrow={
          <Breadcrumbs
            items={[
              { label: 'Clients', href: '/dashboard' },
              { label: client?.legal_entity_name ?? 'Client', href: `/dashboard/clients/${id}` },
              ...(project ? [{ label: project.project_ref }] : []),
              { label: `Case ${kase.case_ref}`, href: caseHref },
            ]}
          />
        }
        title={doc.name}
        description={
          <span className="inline-flex flex-wrap items-center gap-2 text-sm">
            <ExtractionStatusBadge status={status} />
            {fileKindLabel(doc.mime_type)} · {formatBytes(doc.size_bytes)}
            {status === 'done' && doc.extracted_at ? ` · read ${(await getFormatters()).formatDateTime(doc.extracted_at)}` : null}
          </span>
        }
        actions={
          <>
            <DocumentActions documentId={doc.id} clientId={id} caseId={caseId} status={status} />
            <Button asChild variant="outline">
              <Link href={caseHref}>
                <ArrowLeft aria-hidden="true" />
                Back to case
              </Link>
            </Button>
          </>
        }
      />
      <div className="flex flex-col gap-4 px-6 py-6 lg:px-10">
        <ResultsStepper caseHref={caseHref} ids={parseUploadedIds(uploaded)} currentId={doc.id} />
        {status === 'failed' && extractionError ? (
          <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {extractionError}
          </p>
        ) : null}
        {status === 'done' && report ? (
          <ExtractionReportView report={report} copyText={doc.content_markdown} documentId={doc.id} checks={parseBlockChecks(doc.block_checks)} />
        ) : (
          <DocumentContent
            caseId={caseId}
            documentId={doc.id}
            status={status}
            documentName={doc.name}
            progress={doc.extraction_progress as ExtractionProgress | null}
            content={doc.content_markdown}
            truncated={doc.content_truncated}
          />
        )}
      </div>
    </DocumentViewerProvider>
  )
}
