import 'server-only'

import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export type MemberRole = 'owner' | 'admin' | 'member'

export type Membership = {
  companyId: string
  role: MemberRole
}

/** Request-scoped: the layout and page share one auth round trip. */
export const getRequestUser = cache(async () => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return { supabase, user }
})

export const getMembership = cache(async (): Promise<Membership | null> => {
  const { supabase, user } = await getRequestUser()
  if (!user) return null
  const { data } = await supabase
    .from('company_memberships')
    .select('company_id, role')
    .eq('user_id', user.id)
    .eq('status', 'active')
    .maybeSingle()
  if (!data) return null
  return { companyId: data.company_id, role: data.role as MemberRole }
})

/** For pages under /dashboard: signed in AND an active company member. */
export async function requireMember() {
  const { supabase, user } = await getRequestUser()
  if (!user) redirect('/signin')
  const membership = await getMembership()
  if (!membership) redirect('/onboarding')
  return { supabase, user, membership }
}

export function isManager(role: MemberRole | null | undefined) {
  return role === 'owner' || role === 'admin'
}
