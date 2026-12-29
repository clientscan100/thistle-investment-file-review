import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Decision, IaatResult, Review, SheetProgress } from '@/lib/iaat/types'

export type CaseExtraction = {
  status: 'running' | 'done' | 'failed'
  progress: SheetProgress | null
  error: string | null
  result: IaatResult | null
  startedAt: string
  finishedAt: string | null
}

/** Reads with the signed-in user's own client, so row level security limits it to their company. */
export async function loadExtraction(supabase: SupabaseClient, caseId: string): Promise<CaseExtraction | null> {
  const { data } = await supabase
    .from('case_extractions')
    .select('status, progress, error, result, started_at, finished_at')
    .eq('case_id', caseId)
    .maybeSingle()
  if (!data) return null
  return {
    status: data.status,
    progress: data.progress,
    error: data.error,
    result: data.result,
    startedAt: data.started_at,
    finishedAt: data.finished_at,
  }
}

export async function loadReviews(
  supabase: SupabaseClient,
  caseId: string,
  { includeReviewers = true }: { includeReviewers?: boolean } = {},
): Promise<Review[]> {
  const { data, error } = await supabase
    .from('case_extraction_reviews')
    .select('answer_key, decision, value, found_value, reviewed_by, reviewed_at')
    .eq('case_id', caseId)
    .order('reviewed_at')
  if (error) throw new Error(`Could not load the review decisions: ${error.message}`)

  const userIds = [...new Set(data.map((r) => r.reviewed_by).filter(Boolean))]
  const { data: profiles } = includeReviewers && userIds.length
    ? await supabase.from('profiles').select('id, full_name, email').in('id', userIds)
    : { data: [] }
  const names = new Map((profiles ?? []).map((p) => [p.id, p.full_name || p.email]))
  return data.map((r) => ({
    key: r.answer_key,
    decision: r.decision as Decision,
    value: r.value,
    foundValue: r.found_value,
    reviewer: names.get(r.reviewed_by) ?? null,
    reviewedAt: r.reviewed_at,
  }))
}
