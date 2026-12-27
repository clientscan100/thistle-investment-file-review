import 'server-only'

import { cache } from 'react'
import { getRequestUser } from '@/lib/auth/session'
import { toDisplayPrefs } from '@/lib/display-prefs'
import { makeFormatters } from '@/lib/format'

export type OwnProfile = {
  full_name: string | null
  email: string | null
  job_title: string | null
  phone: string | null
  professional_registration: string | null
  time_zone: string
  date_format: string
  notify_read_finished: boolean
  notify_read_failed: boolean
}

/** Request-scoped: the layout, the page and every date on it share one read of the signed-in person's profile. */
export const getOwnProfile = cache(async (): Promise<OwnProfile | null> => {
  const { supabase, user } = await getRequestUser()
  if (!user) return null
  const { data } = await supabase
    .from('profiles')
    .select('full_name, email, job_title, phone, professional_registration, time_zone, date_format, notify_read_finished, notify_read_failed')
    .eq('id', user.id)
    .maybeSingle()
  return data
})

export async function getDisplayPrefs() {
  return toDisplayPrefs(await getOwnProfile())
}

export async function getFormatters() {
  return makeFormatters(await getDisplayPrefs())
}
