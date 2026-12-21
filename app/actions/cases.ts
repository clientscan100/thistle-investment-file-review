'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getMembership, getRequestUser } from '@/lib/auth/session'
import { CASE_REF_MAX_LENGTH } from '@/lib/cases/constants'
import type { ActionResult } from '@/app/actions/firm'

const CaseSchema = z.object({
  case_ref: z
    .string()
    .trim()
    .min(1, 'Case reference is required')
    .max(CASE_REF_MAX_LENGTH, `Case reference can be up to ${CASE_REF_MAX_LENGTH} characters`),
  project_ref: z
    .string()
    .trim()
    .max(100, 'Project reference can be up to 100 characters')
    .transform((v) => (v === '' ? null : v)),
})

export type CaseInput = z.input<typeof CaseSchema>

const UNIQUE_VIOLATION = '23505'
const DUPLICATE_MESSAGE = 'This client already has a case with that reference.'

async function ctx() {
  const { supabase, user } = await getRequestUser()
  const membership = await getMembership()
  if (!user || !membership) return null
  return { supabase, user, membership }
}

export async function createCase(clientId: string, input: CaseInput): Promise<ActionResult<{ id: string }>> {
  if (!z.string().uuid().safeParse(clientId).success) return { ok: false, error: 'Client not found.' }
  const parsed = CaseSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Please check the form.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }

  const { data, error } = await c.supabase
    .from('cases')
    .insert({ ...parsed.data, client_id: clientId, company_id: c.membership.companyId, created_by: c.user.id })
    .select('id')
    .single()
  if (error || !data) {
    if (error?.code === UNIQUE_VIOLATION) return { ok: false, error: DUPLICATE_MESSAGE }
    console.error('[cases] insert failed', error?.message)
    return { ok: false, error: 'Could not save the case. Please try again.' }
  }
  revalidatePath(`/dashboard/clients/${clientId}`)
  return { ok: true, data: { id: data.id } }
}

export async function updateCase(id: string, input: CaseInput): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: 'Case not found.' }
  const parsed = CaseSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Please check the form.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }

  const { data, error } = await c.supabase
    .from('cases')
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('id, client_id')
  if (error) {
    if (error.code === UNIQUE_VIOLATION) return { ok: false, error: DUPLICATE_MESSAGE }
    return { ok: false, error: 'Could not save the case. Please try again.' }
  }
  const row = data?.[0]
  if (!row) return { ok: false, error: 'Case not found.' }
  revalidatePath(`/dashboard/clients/${row.client_id}`)
  revalidatePath(`/dashboard/clients/${row.client_id}/cases/${id}`)
  return { ok: true }
}

export async function deleteCase(id: string): Promise<ActionResult<{ clientId: string }>> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: 'Case not found.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }

  const { data: docs } = await c.supabase.from('client_documents').select('storage_path').eq('case_id', id)
  const { data, error } = await c.supabase.from('cases').delete().eq('id', id).select('id, client_id')
  if (error) return { ok: false, error: 'Could not delete the case. Please try again.' }
  const row = data?.[0]
  if (!row) return { ok: false, error: 'Only an owner or admin can delete a case.' }

  const paths = (docs ?? []).map((d) => d.storage_path)
  if (paths.length) {
    const { error: storageError } = await c.supabase.storage.from('client-documents').remove(paths)
    if (storageError) console.error('[cases] storage cleanup failed', storageError.message)
  }
  revalidatePath(`/dashboard/clients/${row.client_id}`)
  return { ok: true, data: { clientId: row.client_id } }
}
