import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

export async function writeAudit(
  service: SupabaseClient,
  entry: {
    companyId: string
    actorUserId: string
    targetUserId?: string | null
    eventType: string
    metadata?: Record<string, unknown>
  },
) {
  const { error } = await service.from('company_audit_log').insert({
    company_id: entry.companyId,
    actor_user_id: entry.actorUserId,
    target_user_id: entry.targetUserId ?? null,
    event_type: entry.eventType,
    metadata: entry.metadata ?? {},
  })
  if (error) console.error('[audit] insert failed', entry.eventType, error.message)
}
