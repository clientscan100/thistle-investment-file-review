import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getMembership, getRequestUser } from '@/lib/auth/session'
import type { CaseStatus } from '@/lib/cases/status'
import type { ExtractionProgress } from '@/lib/documents/progress'
import { isStoppedRead } from '@/lib/documents/running'
import { isSheetRunning } from '@/lib/iaat/running'
import type { SheetProgress } from '@/lib/iaat/types'

const NO_STORE = { 'Cache-Control': 'no-store' }

/** What pages poll while something is being read or filled in: statuses and progress only, never document text. */
export async function GET(_req: Request, { params }: { params: Promise<{ caseId: string }> }) {
  const { caseId } = await params
  if (!z.string().uuid().safeParse(caseId).success) return NextResponse.json({ error: 'Case not found.' }, { status: 404 })

  const { supabase, user } = await getRequestUser()
  const membership = await getMembership()
  if (!user || !membership) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })

  // The user's own client, so RLS still decides what they can see.
  const [documents, sheet] = await Promise.all([
    supabase
      .from('client_documents')
      .select('id, extraction_status, extraction_progress, extracted_at, created_at')
      .eq('case_id', caseId)
      .eq('company_id', membership.companyId),
    supabase
      .from('case_extractions')
      .select('status, progress, started_at')
      .eq('case_id', caseId)
      .eq('company_id', membership.companyId)
      .maybeSingle(),
  ])
  if (documents.error || sheet.error) return NextResponse.json({ error: 'Could not check progress.' }, { status: 500, headers: NO_STORE })

  const body: CaseStatus = {
    documents: documents.data.map((d) => {
      const stopped = isStoppedRead(d.extraction_status, d.extracted_at, d.created_at)
      return {
        id: d.id,
        status: stopped ? 'failed' : d.extraction_status,
        progress: stopped ? null : (d.extraction_progress as ExtractionProgress | null),
      }
    }),
    sheet: sheet.data
      ? {
          running: isSheetRunning(sheet.data.status, sheet.data.started_at),
          progress: sheet.data.progress as SheetProgress | null,
        }
      : null,
  }
  return NextResponse.json(body, { headers: NO_STORE })
}
