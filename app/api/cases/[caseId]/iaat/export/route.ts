import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getMembership, getRequestUser } from '@/lib/auth/session'
import { getFormatters } from '@/lib/auth/profile'
import { loadExtraction, loadReviews } from '@/lib/iaat/load'
import { buildWorkbook } from '@/lib/iaat/workbook'

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export async function GET(_req: Request, { params }: { params: Promise<{ caseId: string }> }) {
  const { caseId } = await params
  if (!z.string().uuid().safeParse(caseId).success) return NextResponse.json({ error: 'Case not found.' }, { status: 404 })
  const { supabase, user } = await getRequestUser()
  const membership = await getMembership()
  if (!user || !membership) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 })

  const [{ data: kase }, extraction, reviews, { data: profile }] = await Promise.all([
    supabase.from('cases').select('case_ref, projects(project_ref)').eq('id', caseId).maybeSingle(),
    loadExtraction(supabase, caseId),
    loadReviews(supabase, caseId),
    supabase.from('profiles').select('full_name, email').eq('id', user.id).maybeSingle(),
  ])
  if (!kase) return NextResponse.json({ error: 'Case not found.' }, { status: 404 })
  if (!extraction?.result) return NextResponse.json({ error: 'The sheet has not been filled in yet.' }, { status: 409 })

  const project = kase.projects as unknown as { project_ref: string } | null
  const file = await buildWorkbook({
    result: extraction.result,
    reviews,
    caseRef: kase.case_ref,
    projectRef: project?.project_ref ?? null,
    filledAt: (await getFormatters()).formatDateTime(extraction.finishedAt),
    reviewer: profile?.full_name || profile?.email || user.email || null,
    reviewedOn: new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London' }).format(new Date()),
  })
  const name = `IAAT extraction - ${kase.case_ref}.xlsx`
  return new NextResponse(new Uint8Array(file), {
    headers: {
      'Content-Type': XLSX_MIME,
      'Content-Disposition': `attachment; filename="${name.replace(/[^\w .-]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      'Cache-Control': 'private, no-store',
    },
  })
}
