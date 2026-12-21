import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getMembership, getRequestUser } from '@/lib/auth/session'
import { extractDataPoints, UserFacingError, type StoredDataPoints } from '@/lib/documents/extract'
import { createServiceClient } from '@/lib/supabase/server'

export const maxDuration = 300

const STALE_RUNNING_MS = 10 * 60 * 1000

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const { supabase, user } = await getRequestUser()
  const membership = await getMembership()
  if (!user || !membership) return NextResponse.json({ error: 'Unauthorised' }, { status: 401 })

  // Read through the user's own client so RLS confirms the document is in their firm.
  const { data: doc } = await supabase
    .from('client_documents')
    .select('id, company_id, storage_path, mime_type, extraction_status, created_at, extracted_at, data_points')
    .eq('id', id)
    .maybeSingle()
  if (!doc || doc.company_id !== membership.companyId) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const service = createServiceClient()
  const staleBefore = new Date(Date.now() - STALE_RUNNING_MS).toISOString()

  // Claim the job: only one run at a time, unless a previous run has clearly died.
  const { data: claimed } = await service
    .from('client_documents')
    .update({ extraction_status: 'running', extraction_error: null, extracted_at: new Date().toISOString() })
    .eq('id', id)
    .eq('company_id', membership.companyId)
    .or(`extraction_status.neq.running,extracted_at.lt.${staleBefore}`)
    .select('id')
  if (!claimed?.length) return NextResponse.json({ error: 'Already reading this document' }, { status: 409 })

  try {
    const [{ data: file, error: downloadError }, { data: defs, error: defsError }] = await Promise.all([
      service.storage.from('client-documents').download(doc.storage_path),
      service.from('data_point_definitions').select('key, label, category, description').order('sort_order'),
    ])
    if (downloadError || !file) throw new UserFacingError('The uploaded file could not be found. Please upload it again.')
    if (defsError || !defs?.length) throw new Error('No data point definitions')

    const extracted = await extractDataPoints(new Uint8Array(await file.arrayBuffer()), doc.mime_type, defs)

    // Keep any values a person has already corrected.
    const previous = (doc.data_points ?? {}) as StoredDataPoints
    const merged: StoredDataPoints = { ...extracted }
    for (const [key, point] of Object.entries(previous)) {
      if (point?.edited) merged[key] = point
    }

    await service
      .from('client_documents')
      .update({ extraction_status: 'done', data_points: merged, extracted_at: new Date().toISOString(), extraction_error: null })
      .eq('id', id)

    return NextResponse.json({ ok: true })
  } catch (error) {
    const message = error instanceof UserFacingError ? error.message : 'We could not read this document. Please try again.'
    console.error('[extract] failed', id, error instanceof Error ? error.message : error)
    await service.from('client_documents').update({ extraction_status: 'failed', extraction_error: message }).eq('id', id)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
