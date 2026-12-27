'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getMembership, getRequestUser } from '@/lib/auth/session'
import { CASE_REF_MAX_LENGTH, PROJECT_REF_MAX_LENGTH } from '@/lib/cases/constants'
import { findOrCreateProject } from '@/lib/cases/projects'
import type { ActionResult } from '@/app/actions/firm'

const CaseSchema = z.object({
  case_ref: z
    .string()
    .trim()
    .min(1, 'Case reference is required')
    .max(CASE_REF_MAX_LENGTH, `Case reference can be up to ${CASE_REF_MAX_LENGTH} characters`),
  project_id: z.string().uuid('Choose a project from the list').nullable(),
  new_project_ref: z
    .string()
    .trim()
    .min(1, 'Project reference is required')
    .max(PROJECT_REF_MAX_LENGTH, `Project reference can be up to ${PROJECT_REF_MAX_LENGTH} characters`)
    .nullable(),
})

export type CaseInput = z.input<typeof CaseSchema>

const UNIQUE_VIOLATION = '23505'
const FOREIGN_KEY_VIOLATION = '23503'
const PROJECT_MISSING_MESSAGE = 'That project no longer exists. Choose another one.'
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

  const { case_ref, new_project_ref } = parsed.data
  const project_id = new_project_ref
    ? await findOrCreateProject(c.supabase, { ref: new_project_ref, clientId, companyId: c.membership.companyId, userId: c.user.id })
    : parsed.data.project_id
  if (new_project_ref && !project_id) return { ok: false, error: 'Could not save the project. Please try again.' }

  const { data, error } = await c.supabase
    .from('cases')
    .insert({ case_ref, project_id, client_id: clientId, company_id: c.membership.companyId, created_by: c.user.id })
    .select('id')
    .single()
  if (error || !data) {
    if (error?.code === UNIQUE_VIOLATION) return { ok: false, error: DUPLICATE_MESSAGE }
    if (error?.code === FOREIGN_KEY_VIOLATION) return { ok: false, error: PROJECT_MISSING_MESSAGE }
    console.error('[cases] insert failed', error?.message)
    return { ok: false, error: 'Could not save the case. Please try again.' }
  }
  revalidatePath(`/dashboard/clients/${clientId}`)
  revalidatePath('/dashboard')
  return { ok: true, data: { id: data.id } }
}

export async function updateCase(id: string, input: CaseInput): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: 'Case not found.' }
  const parsed = CaseSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Please check the form.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }

  const { case_ref, new_project_ref } = parsed.data
  let project_id = parsed.data.project_id
  if (new_project_ref) {
    const { data: existing } = await c.supabase.from('cases').select('client_id').eq('id', id).maybeSingle()
    if (!existing) return { ok: false, error: 'Case not found.' }
    project_id = await findOrCreateProject(c.supabase, {
      ref: new_project_ref,
      clientId: existing.client_id,
      companyId: c.membership.companyId,
      userId: c.user.id,
    })
    if (!project_id) return { ok: false, error: 'Could not save the project. Please try again.' }
  }

  const { data, error } = await c.supabase
    .from('cases')
    .update({ case_ref, project_id, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('id, client_id')
  if (error) {
    if (error.code === UNIQUE_VIOLATION) return { ok: false, error: DUPLICATE_MESSAGE }
    if (error.code === FOREIGN_KEY_VIOLATION) return { ok: false, error: PROJECT_MISSING_MESSAGE }
    return { ok: false, error: 'Could not save the case. Please try again.' }
  }
  const row = data?.[0]
  if (!row) return { ok: false, error: 'Case not found.' }
  revalidatePath(`/dashboard/clients/${row.client_id}`)
  revalidatePath(`/dashboard/clients/${row.client_id}/cases/${id}`)
  return { ok: true }
}

export async function moveCase(id: string, projectId: string | null): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: 'Case not found.' }
  if (projectId !== null && !z.string().uuid().safeParse(projectId).success) {
    return { ok: false, error: 'Choose a project from the list.' }
  }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }

  const { data: kase, error: lookupError } = await c.supabase
    .from('cases')
    .select('client_id, project_id')
    .eq('id', id)
    .eq('company_id', c.membership.companyId)
    .maybeSingle()
  if (lookupError) return { ok: false, error: 'Could not find the case. Please try again.' }
  if (!kase) return { ok: false, error: 'Case not found.' }
  if (kase.project_id === projectId) return { ok: true }

  if (projectId) {
    const { data: project, error: projectError } = await c.supabase
      .from('projects')
      .select('id')
      .eq('id', projectId)
      .eq('client_id', kase.client_id)
      .eq('company_id', c.membership.companyId)
      .maybeSingle()
    if (projectError) return { ok: false, error: 'Could not check the project. Please try again.' }
    if (!project) return { ok: false, error: PROJECT_MISSING_MESSAGE }
  }

  const { data, error } = await c.supabase
    .from('cases')
    .update({ project_id: projectId, updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('company_id', c.membership.companyId)
    .select('id')
  if (error) {
    if (error.code === FOREIGN_KEY_VIOLATION) return { ok: false, error: PROJECT_MISSING_MESSAGE }
    console.error('[cases] move failed', error.message)
    return { ok: false, error: 'Could not move the case. Please try again.' }
  }
  if (!data?.length) return { ok: false, error: 'Case not found.' }
  revalidatePath(`/dashboard/clients/${kase.client_id}`)
  revalidatePath(`/dashboard/clients/${kase.client_id}/cases/${id}`)
  revalidatePath('/dashboard/cases')
  return { ok: true }
}

export async function deleteCase(id: string, confirmation: string): Promise<ActionResult<{ clientId: string }>> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: 'Case not found.' }
  const parsedConfirmation = z.string().max(CASE_REF_MAX_LENGTH).safeParse(confirmation)
  if (!parsedConfirmation.success) return { ok: false, error: 'Case reference does not match.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }

  const { data: kase, error: verificationError } = await c.supabase
    .from('cases')
    .select('case_ref')
    .eq('id', id)
    .eq('company_id', c.membership.companyId)
    .maybeSingle()
  if (verificationError) return { ok: false, error: 'Could not verify the case. Please try again.' }
  if (!kase || kase.case_ref !== parsedConfirmation.data) return { ok: false, error: 'Case reference does not match.' }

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
  revalidatePath('/dashboard/cases')
  revalidatePath('/dashboard')
  return { ok: true, data: { clientId: row.client_id } }
}
