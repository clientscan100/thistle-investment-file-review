import Link from 'next/link'
import { notFound } from 'next/navigation'
import { z } from 'zod'
import { ChevronLeft } from 'lucide-react'
import { PageHeader } from '@/components/app/page-header'
import { DataPointReview } from '@/components/documents/data-point-review'
import { DocumentActions } from '@/components/documents/document-actions'
import { ExtractionStatusBadge, type ExtractionStatus } from '@/components/documents/extraction-status-badge'
import { requireMember } from '@/lib/auth/session'
import type { StoredDataPoints } from '@/lib/documents/extract'
import { fileKindLabel } from '@/lib/documents/constants'
import { formatBytes, formatDateTime } from '@/lib/format'

export const metadata = { title: 'Document' }

export default async function DocumentPage({ params }: { params: Promise<{ id: string; docId: string }> }) {
  const { id, docId } = await params
  if (!z.string().uuid().safeParse(id).success || !z.string().uuid().safeParse(docId).success) notFound()
  const { supabase } = await requireMember()

  const [{ data: doc }, { data: defs }, { data: client }] = await Promise.all([
    supabase
      .from('client_documents')
      .select('id, client_id, name, mime_type, size_bytes, extraction_status, extraction_error, data_points, extracted_at, created_at')
      .eq('id', docId)
      .eq('client_id', id)
      .maybeSingle(),
    supabase.from('data_point_definitions').select('key, label, category, description').order('sort_order'),
    supabase.from('clients').select('first_name, last_name').eq('id', id).maybeSingle(),
  ])
  if (!doc || !client) notFound()

  const status = doc.extraction_status as ExtractionStatus

  return (
    <>
      <PageHeader
        eyebrow={
          <Link href={`/dashboard/clients/${id}`} className="inline-flex items-center gap-1 hover:text-foreground">
            <ChevronLeft className="size-4" aria-hidden="true" />
            {client.first_name} {client.last_name}
          </Link>
        }
        title={doc.name}
        description={
          <span className="inline-flex flex-wrap items-center gap-2 text-sm">
            <ExtractionStatusBadge status={status} />
            {fileKindLabel(doc.mime_type)} · {formatBytes(doc.size_bytes)}
            {status === 'done' && doc.extracted_at ? ` · read ${formatDateTime(doc.extracted_at)}` : null}
          </span>
        }
        actions={<DocumentActions documentId={doc.id} clientId={id} status={status} />}
      />
      <div className="flex flex-col gap-4 px-6 py-6 lg:px-10">
        {status === 'failed' && doc.extraction_error ? (
          <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {doc.extraction_error}
          </p>
        ) : null}
        <DataPointReview
          documentId={doc.id}
          status={status}
          definitions={defs ?? []}
          points={(doc.data_points ?? {}) as StoredDataPoints}
        />
      </div>
    </>
  )
}
