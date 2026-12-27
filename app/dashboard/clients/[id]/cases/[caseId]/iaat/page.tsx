import Link from 'next/link'
import { notFound } from 'next/navigation'
import { z } from 'zod'
import { Breadcrumbs } from '@/components/app/breadcrumbs'
import { PageHeader } from '@/components/app/page-header'
import { DocumentSetup, type SetupDocument } from '@/components/iaat/document-setup'
import { DownloadButton } from '@/components/iaat/download-button'
import { FillAgainButton } from '@/components/iaat/fill-again-button'
import { FillingProgress } from '@/components/iaat/filling-progress'
import { ReviewWorkspace } from '@/components/iaat/review-workspace'
import { requireMember } from '@/lib/auth/session'
import { getFormatters } from '@/lib/auth/profile'
import { suggestDocumentType, type DocumentType } from '@/lib/iaat/document-types'
import { loadExtraction, loadReviews } from '@/lib/iaat/load'
import { isSheetRunning } from '@/lib/iaat/running'
import { buildSheet, isFromOlderVersion, type UsedDocument } from '@/lib/iaat/types'

export const metadata = { title: 'Investment Advice Assessment (IAAT)' }

const COVERS = 'Firm and adviser, advice details, client facts, objectives, expenditure and recommended products.'

type CurrentDocument = SetupDocument & { readAt: string | null }

/** True when documents were added, removed, re-read or re-labelled after the sheet was filled in. */
function documentsChanged(used: UsedDocument[], current: CurrentDocument[]) {
  const included = current.filter((d) => d.included && d.ready)
  return (
    included.length !== used.length ||
    included.some((d) => !used.some((u) => u.id === d.id && u.type === d.type && u.readAt === d.readAt))
  )
}

export default async function IaatPage({ params }: { params: Promise<{ id: string; caseId: string }> }) {
  const { id, caseId } = await params
  const uuid = z.string().uuid()
  if (!uuid.safeParse(id).success || !uuid.safeParse(caseId).success) notFound()
  const { supabase } = await requireMember()

  const [{ data: kase }, { data: rows }, extraction, reviews] = await Promise.all([
    supabase.from('cases').select('case_ref, clients(legal_entity_name), projects(project_ref)').eq('id', caseId).eq('client_id', id).maybeSingle(),
    supabase
      .from('client_documents')
      .select('id, name, extraction_status, extracted_at, content_chars, content_opening, review_type, review_included')
      .eq('case_id', caseId)
      .order('created_at'),
    loadExtraction(supabase, caseId),
    loadReviews(supabase, caseId),
  ])
  if (!kase) notFound()
  const client = kase.clients as unknown as { legal_entity_name: string } | null
  const project = kase.projects as unknown as { project_ref: string } | null
  const caseHref = `/dashboard/clients/${id}/cases/${caseId}`

  const documents: CurrentDocument[] = (rows ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    type: (r.review_type as DocumentType | null) ?? suggestDocumentType(r.name, r.content_opening),
    included: r.review_included,
    ready: r.extraction_status === 'done' && (r.content_chars ?? 0) > 0,
    readAt: r.extracted_at,
  }))
  const setup: SetupDocument[] = documents.map(({ readAt: _readAt, ...d }) => d)

  const running = isSheetRunning(extraction?.status, extraction?.startedAt)
  const failure = extraction?.status === 'failed' ? extraction.error : extraction?.status === 'running' && !running ? 'The last attempt did not finish. Please try again.' : null
  const result = extraction?.result ?? null
  const sheetItems = result ? (({ caseItems, products }) => [...caseItems, ...products.flatMap((p) => p.items)])(buildSheet(result, reviews)) : []
  const toDecide = sheetItems.filter((i) => i.needsDecision).length
  const unchecked = sheetItems.filter((i) => !i.review && i.answer?.status !== 'not_needed').length

  return (
    <>
      <PageHeader
        eyebrow={
          <Breadcrumbs
            items={[
              { label: 'Clients', href: '/dashboard' },
              { label: client?.legal_entity_name ?? 'Client', href: `/dashboard/clients/${id}` },
              ...(project ? [{ label: project.project_ref, href: `/dashboard/clients/${id}` }] : []),
              { label: `Case ${kase.case_ref}`, href: caseHref },
            ]}
          />
        }
        title="Investment Advice Assessment (IAAT)"
        description={
          result && !running
            ? `${COVERS} Filled in ${(await getFormatters()).formatDateTime(extraction?.finishedAt)}.`
            : COVERS
        }
        actions={
          result && !running ? (
            <>
              <FillAgainButton caseId={caseId} documents={setup} />
              <DownloadButton caseId={caseId} unchecked={unchecked} toDecide={toDecide} />
            </>
          ) : null
        }
      />
      <div className="flex flex-col gap-4 px-6 py-6 lg:px-10">
        {failure && !running ? (
          <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {failure}
          </p>
        ) : null}
        {running ? (
          <FillingProgress caseId={caseId} progress={extraction?.progress ?? null} />
        ) : result ? (
          <>
            {isFromOlderVersion(result) ? (
              <p role="status" className="rounded-md border border-warning/40 bg-warning-muted px-4 py-3 text-sm text-warning-foreground">
                This sheet was filled in before every section was available. Fill it in again to add the missing ones. Your decisions are kept.
              </p>
            ) : null}
            {documentsChanged(result.documents, documents) ? (
              <p role="status" className="rounded-md border border-warning/40 bg-warning-muted px-4 py-3 text-sm text-warning-foreground">
                The documents in this case have changed since the sheet was filled in. Fill it in again to bring it up to date.
              </p>
            ) : null}
            <ReviewWorkspace key={extraction?.finishedAt} caseId={caseId} caseHref={caseHref} result={result} reviews={reviews} />
          </>
        ) : documents.length ? (
          <section aria-labelledby="setup-heading" className="flex max-w-4xl flex-col gap-4">
            <div className="flex flex-col gap-1">
              <h2 id="setup-heading" className="font-serif text-lg font-semibold text-brand">
                Check the documents
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
                The type decides which document is trusted first when they disagree. Leave out old versions and anything that is not needed.
              </p>
            </div>
            <DocumentSetup caseId={caseId} documents={setup} submitLabel="Generate the assessment" />
          </section>
        ) : (
          <p className="text-sm text-muted-foreground">
            This case has no documents yet.{' '}
            <Link href={caseHref} className="font-medium text-primary underline underline-offset-4">
              Upload some first
            </Link>
            .
          </p>
        )}
      </div>
    </>
  )
}
