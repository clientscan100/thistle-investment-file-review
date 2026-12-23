import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getMembership, getRequestUser } from '@/lib/auth/session'
import { extractDocument, UserFacingError } from '@/lib/documents/extract'
import { createProgressRecorder } from '@/lib/documents/progress-recorder'
import { reportToMarkdown } from '@/lib/documents/report'
import { storableValue } from '@/lib/documents/storable-text'
import { createServiceClient } from '@/lib/supabase/server'

import { STALE_READ_MS } from '@/lib/documents/running'

export const maxDuration = 300

const STALE_RUNNING_MS = STALE_READ_MS
/** Stop starting new work well before the platform limit so the result can still be saved. */
const TIME_BUDGET_MS = 235_000

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const startedAt = Date.now()
  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { supabase, user } = await getRequestUser()
  const membership = await getMembership()
  if (!user || !membership) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  // Read through the user's own client so RLS confirms the document is in their company.
  const { data: doc } = await supabase
    .from('client_documents')
    .select('id, company_id, storage_path, mime_type')
    .eq('id', id)
    .maybeSingle()
  if (!doc || doc.company_id !== membership.companyId) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const service = createServiceClient()
  const staleBefore = new Date(Date.now() - STALE_RUNNING_MS).toISOString()

  // Claim the job: only one run at a time, unless a previous run has clearly died.
  const { data: claimed } = await service
    .from('client_documents')
    // Reading again creates new block ids, so checks made on the old reading no longer point at anything.
    .update({ extraction_status: 'running', extraction_error: null, extraction_progress: null, block_checks: {}, extracted_at: new Date().toISOString() })
    .eq('id', id)
    .eq('company_id', membership.companyId)
    .or(`extraction_status.neq.running,extracted_at.lt.${staleBefore}`)
    .select('id')
  if (!claimed?.length) return NextResponse.json({ error: 'Already reading this document' }, { status: 409 })

  const progress = createProgressRecorder((value) =>
    service.from('client_documents').update({ extraction_progress: value }).eq('id', id).eq('extraction_status', 'running'),
  )

  try {
    const { data: file, error: downloadError } = await service.storage.from('client-documents').download(doc.storage_path)
    if (downloadError || !file) throw new UserFacingError('The uploaded file could not be found. Please upload it again.')

    const report = storableValue(
      await extractDocument(new Uint8Array(await file.arrayBuffer()), doc.mime_type, startedAt + TIME_BUDGET_MS, progress.record),
    )
    await progress.stop()

    const { error: saveError } = await service
      .from('client_documents')
      .update({
        extraction_status: 'done',
        extraction_report: report,
        overall_confidence: report.stats.overallConfidence,
        gap_count: report.gaps.length,
        content_markdown: reportToMarkdown(report.blocks),
        content_truncated: report.gaps.some((g) => g.kind === 'not_processed' && g.location === 'End of document'),
        extracted_at: new Date().toISOString(),
        extraction_error: null,
        extraction_progress: null,
      })
      .eq('id', id)
    if (saveError) throw new Error(`result not saved: ${saveError.message}`)

    return NextResponse.json({ ok: true })
  } catch (error) {
    const message = error instanceof UserFacingError ? error.message : 'We could not read this document. Please try again.'
    console.error('[extract] failed', id, error instanceof Error ? error.message : error)
    await progress.stop()
    await service
      .from('client_documents')
      .update({ extraction_status: 'failed', extraction_error: message, extraction_progress: null })
      .eq('id', id)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
