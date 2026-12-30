import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getMembership, getRequestUser } from '@/lib/auth/session'
import { UserFacingError } from '@/lib/documents/errors'
import type { ExtractionReport } from '@/lib/documents/report'
import { DOCUMENT_TYPES, labelDocuments } from '@/lib/iaat/document-types'
import { fillSheet } from '@/lib/iaat/run'
import type { StoredDocument } from '@/lib/iaat/sources'
import type { IaatResult, SheetProgress } from '@/lib/iaat/types'
import { createServiceClient } from '@/lib/supabase/server'

export const maxDuration = 300

/** Stops waiting for the AI in time to save the outcome before the platform limit. */
const TIME_BUDGET_MS = 280_000
const STALE_RUNNING_MS = 6 * 60 * 1000
const WORD_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const UNIQUE_VIOLATION = '23505'

const BodySchema = z.object({
  documents: z
    .array(z.object({ id: z.string().uuid(), type: z.enum(DOCUMENT_TYPES), included: z.boolean() }))
    .min(1)
    .max(100),
})

type Service = ReturnType<typeof createServiceClient>

/** Only one run per case at a time, unless an earlier one has clearly died. Returns the products from the last result. */
async function claimRun(service: Service, caseId: string, companyId: string, userId: string) {
  const start = { status: 'running', progress: null, error: null, started_by: userId, started_at: new Date().toISOString() }
  const staleBefore = new Date(Date.now() - STALE_RUNNING_MS).toISOString()
  const { data: claimed, error } = await service
    .from('case_extractions')
    .update(start)
    .eq('case_id', caseId)
    .or(`status.neq.running,started_at.lt.${staleBefore}`)
    .select('result')
  if (error) throw error
  if (claimed.length) return { products: (claimed[0].result as IaatResult | null)?.products ?? [] }

  const { error: insertError } = await service.from('case_extractions').insert({ case_id: caseId, company_id: companyId, ...start })
  if (!insertError) return { products: [] }
  if (insertError.code === UNIQUE_VIOLATION) return null
  throw insertError
}

export async function POST(req: Request, { params }: { params: Promise<{ caseId: string }> }) {
  const signal = AbortSignal.timeout(TIME_BUDGET_MS)
  const { caseId } = await params
  if (!z.string().uuid().safeParse(caseId).success) return NextResponse.json({ error: 'Case not found.' }, { status: 404 })

  const { supabase, user } = await getRequestUser()
  const membership = await getMembership()
  if (!user || !membership) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })

  const body = BodySchema.safeParse(await req.json().catch(() => null))
  if (!body.success) return NextResponse.json({ error: 'Choose a type for each document.' }, { status: 400 })

  // Read through the user's own client so RLS confirms the case and documents are in their company.
  const [{ data: kase }, { data: rows }] = await Promise.all([
    supabase.from('cases').select('id, clients(legal_entity_name)').eq('id', caseId).maybeSingle(),
    supabase
      .from('client_documents')
      .select('id, name, mime_type, storage_path, extraction_status, extracted_at, content_markdown, extraction_report')
      .eq('case_id', caseId)
      .order('created_at'),
  ])
  if (!kase || !rows) return NextResponse.json({ error: 'Case not found.' }, { status: 404 })

  const choices = new Map(body.data.documents.map((d) => [d.id, d]))
  const included = rows.filter((r) => choices.get(r.id)?.included)
  if (!included.length) return NextResponse.json({ error: 'Choose at least one document to use.' }, { status: 400 })
  if (included.some((r) => r.extraction_status !== 'done' || !r.content_markdown)) {
    return NextResponse.json({ error: 'Some of these documents have not been read yet. Wait for them to finish, or leave them out.' }, { status: 409 })
  }

  const saved = await Promise.all(
    rows
      .filter((r) => choices.has(r.id))
      .map((r) => {
        const choice = choices.get(r.id)!
        return supabase.from('client_documents').update({ review_type: choice.type, review_included: choice.included }).eq('id', r.id)
      }),
  )
  if (saved.some((s) => s.error)) return NextResponse.json({ error: 'Could not save the document types. Please try again.' }, { status: 500 })

  const service = createServiceClient()
  const claim = await claimRun(service, caseId, membership.companyId, user.id)
  if (!claim) return NextResponse.json({ error: 'This sheet is already being filled in.' }, { status: 409 })

  // Writes are queued so a slow one can never overwrite a later one, or the final result.
  let writes: Promise<unknown> = Promise.resolve()
  const onProgress = (progress: SheetProgress) => {
    writes = writes.then(() => service.from('case_extractions').update({ progress }).eq('case_id', caseId))
  }

  try {
    const labelled = labelDocuments(included.map((r) => ({ ...r, type: choices.get(r.id)!.type })))
    const documents: StoredDocument[] = await Promise.all(
      labelled.map(async (r) => {
        const file = r.mime_type === WORD_MIME ? (await service.storage.from('client-documents').download(r.storage_path)).data : null
        return {
          id: r.id,
          name: r.name,
          type: r.type,
          label: r.label,
          readAt: r.extracted_at,
          content: r.content_markdown ?? '',
          report: r.extraction_report as ExtractionReport | null,
          wordFile: file ? new Uint8Array(await file.arrayBuffer()) : null,
        }
      }),
    )
    const client = (kase.clients as unknown as { legal_entity_name: string } | null)?.legal_entity_name ?? 'not known'
    const result = await fillSheet(documents, {
      client,
      previousProducts: claim.products,
      signal,
      onProgress,
    })
    await writes
    // A fresh run starts the review again. Cleared only now, so a failed run keeps the auditor's work.
    const { error: clearError } = await service.from('case_extraction_reviews').delete().eq('case_id', caseId)
    if (clearError) throw clearError
    const { error } = await service
      .from('case_extractions')
      .update({ status: 'done', result, progress: null, error: null, finished_at: new Date().toISOString() })
      .eq('case_id', caseId)
    if (error) throw error
    return NextResponse.json({ ok: true })
  } catch (error) {
    const message = error instanceof UserFacingError ? error.message : 'We could not fill in the sheet. Please try again.'
    console.error('[iaat] failed', caseId, error instanceof Error ? error.message : error)
    await writes
    await service
      .from('case_extractions')
      .update({ status: 'failed', error: message, progress: null, finished_at: new Date().toISOString() })
      .eq('case_id', caseId)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
