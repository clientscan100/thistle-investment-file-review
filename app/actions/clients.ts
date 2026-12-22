'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getMembership, getRequestUser } from '@/lib/auth/session'
import type { ActionResult } from '@/app/actions/firm'

const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === '' ? null : v))

const optionalEmail = (label: string) =>
  optional(254).refine((v) => v === null || z.string().email().safeParse(v).success, `Enter a valid ${label} email`)

const ClientSchema = z.object({
  legal_entity_name: z.string().trim().min(1, 'Legal entity name is required').max(200),
  registered_address: optional(500),
  company_number: optional(20)
    .transform((v) => (v === null ? null : v.toUpperCase().replace(/\s+/g, '')))
    .refine((v) => v === null || /^[A-Z0-9]{1,20}$/.test(v), 'Company number can only contain letters and numbers'),
  reference: optional(100),
  primary_contact_name: optional(200),
  primary_contact_email: optionalEmail('primary contact'),
  secondary_contact_name: optional(200),
  secondary_contact_email: optionalEmail('secondary contact'),
  notes: optional(5000),
})

export type ClientInput = z.input<typeof ClientSchema>

async function ctx() {
  const { supabase, user } = await getRequestUser()
  const membership = await getMembership()
  if (!user || !membership) return null
  return { supabase, user, membership }
}

export async function createClientRecord(input: ClientInput): Promise<ActionResult<{ id: string }>> {
  const parsed = ClientSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Please check the form.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }

  const { data, error } = await c.supabase
    .from('clients')
    .insert({ ...parsed.data, company_id: c.membership.companyId, created_by: c.user.id })
    .select('id')
    .single()
  if (error || !data) {
    console.error('[clients] insert failed', error?.message)
    return { ok: false, error: 'Could not save the client. Please try again.' }
  }
  revalidatePath('/dashboard')
  return { ok: true, data: { id: data.id } }
}

export async function updateClientRecord(id: string, input: ClientInput): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: 'Client not found.' }
  const parsed = ClientSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Please check the form.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }

  const { data, error } = await c.supabase
    .from('clients')
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('id')
  if (error) {
    console.error('[clients] update failed', error.message)
    return { ok: false, error: 'Could not save the client. Please try again.' }
  }
  if (!data?.length) return { ok: false, error: 'Client not found.' }
  revalidatePath(`/dashboard/clients/${id}`)
  revalidatePath('/dashboard')
  return { ok: true }
}

export async function deleteClientRecord(id: string, confirmation: string): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: 'Client not found.' }
  const parsedConfirmation = z.string().max(200).safeParse(confirmation)
  if (!parsedConfirmation.success) return { ok: false, error: 'Client name does not match.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }

  const { data: client, error: verificationError } = await c.supabase
    .from('clients')
    .select('legal_entity_name')
    .eq('id', id)
    .eq('company_id', c.membership.companyId)
    .maybeSingle()
  if (verificationError) return { ok: false, error: 'Could not verify the client. Please try again.' }
  if (!client || client.legal_entity_name !== parsedConfirmation.data) {
    return { ok: false, error: 'Client name does not match.' }
  }
  
  const { data: docs } = await c.supabase.from('client_documents').select('storage_path').eq('client_id', id)
  const { data, error } = await c.supabase.from('clients').delete().eq('id', id).select('id')
  if (error) return { ok: false, error: 'Could not delete the client. Please try again.' }
  if (!data?.length) return { ok: false, error: 'Client not found.' }

  const paths = (docs ?? []).map((d) => d.storage_path)
  if (paths.length) {
    const { error: storageError } = await c.supabase.storage.from('client-documents').remove(paths)
    if (storageError) console.error('[clients] storage cleanup failed', storageError.message)
  }
  revalidatePath('/dashboard')
  return { ok: true }
}
