import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'

export type DeletionImpact =
  /** Not in a company yet (still onboarding): only the sign-in is removed. */
  | { kind: 'no-company' }
  /** Admin or member: the account goes, the company and its data stay. */
  | { kind: 'leave-company'; companyId: string; companyName: string; role: 'admin' | 'member' }
  /** Owner and the only active person: the account AND the whole company with its data go. */
  | { kind: 'delete-company'; companyId: string; companyName: string }
  /** Owner with other active people: must remove them first so the company is not left without an owner. */
  | { kind: 'blocked-owner'; companyId: string; companyName: string; otherMembers: number }

/** What deleting this user's account would do. Used by the settings page and, again, by the delete action. */
export async function getDeletionImpact(service: SupabaseClient, userId: string): Promise<DeletionImpact> {
  const { data: membership } = await service
    .from('company_memberships')
    .select('company_id, role, companies(name)')
    .eq('user_id', userId)
    .eq('status', 'active')
    .maybeSingle()
  if (!membership) return { kind: 'no-company' }

  const company = Array.isArray(membership.companies) ? membership.companies[0] : membership.companies
  const companyName = (company as { name?: string } | null)?.name ?? 'your company'
  const companyId = membership.company_id as string

  if (membership.role !== 'owner') {
    return { kind: 'leave-company', companyId, companyName, role: membership.role === 'admin' ? 'admin' : 'member' }
  }

  const { count } = await service
    .from('company_memberships')
    .select('user_id', { count: 'exact', head: true })
    .eq('company_id', companyId)
    .eq('status', 'active')
    .neq('user_id', userId)
  const otherMembers = count ?? 0
  if (otherMembers > 0) return { kind: 'blocked-owner', companyId, companyName, otherMembers }
  return { kind: 'delete-company', companyId, companyName }
}
