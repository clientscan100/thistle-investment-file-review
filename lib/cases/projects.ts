import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Reuses a project with the same reference (ignoring case), so retrying a case
 * form that failed after its project was created does not hit a duplicate.
 */
export async function findOrCreateProject(
  supabase: SupabaseClient,
  { ref, clientId, companyId, userId }: { ref: string; clientId: string; companyId: string; userId: string },
): Promise<string | null> {
  const { data: existing } = await supabase.from('projects').select('id, project_ref').eq('client_id', clientId)
  const match = existing?.find((p) => p.project_ref.toLowerCase() === ref.toLowerCase())
  if (match) return match.id

  const { data, error } = await supabase
    .from('projects')
    .insert({ project_ref: ref, client_id: clientId, company_id: companyId, created_by: userId })
    .select('id')
    .single()
  if (error) console.error('[projects] insert failed', error.message)
  return data?.id ?? null
}
