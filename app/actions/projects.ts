'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getMembership, getRequestUser } from '@/lib/auth/session'
import { PROJECT_REF_MAX_LENGTH } from '@/lib/cases/constants'
import type { ActionResult } from '@/app/actions/firm'

const ProjectRef = z
  .string()
  .trim()
  .min(1, 'Project reference is required')
  .max(PROJECT_REF_MAX_LENGTH, `Project reference can be up to ${PROJECT_REF_MAX_LENGTH} characters`)

const UNIQUE_VIOLATION = '23505'
const DUPLICATE_MESSAGE = 'This client already has a project with that reference.'

const isUuid = (id: string) => z.string().uuid().safeParse(id).success

async function ctx() {
  const { supabase, user } = await getRequestUser()
  const membership = await getMembership()
  if (!user || !membership) return null
  return { supabase, user, membership }
}

export async function createProject(clientId: string, projectRef: string): Promise<ActionResult> {
  if (!isUuid(clientId)) return { ok: false, error: 'Client not found.' }
  const parsed = ProjectRef.safeParse(projectRef)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Please check the form.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }

  const { error } = await c.supabase
    .from('projects')
    .insert({ project_ref: parsed.data, client_id: clientId, company_id: c.membership.companyId, created_by: c.user.id })
  if (error) {
    if (error.code === UNIQUE_VIOLATION) return { ok: false, error: DUPLICATE_MESSAGE }
    console.error('[projects] insert failed', error.message)
    return { ok: false, error: 'Could not save the project. Please try again.' }
  }
  revalidatePath(`/dashboard/clients/${clientId}`)
  revalidatePath('/dashboard')
  return { ok: true }
}

export async function renameProject(id: string, projectRef: string): Promise<ActionResult> {
  if (!isUuid(id)) return { ok: false, error: 'Project not found.' }
  const parsed = ProjectRef.safeParse(projectRef)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Please check the form.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }

  const { data, error } = await c.supabase
    .from('projects')
    .update({ project_ref: parsed.data, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('client_id')
  if (error) {
    if (error.code === UNIQUE_VIOLATION) return { ok: false, error: DUPLICATE_MESSAGE }
    return { ok: false, error: 'Could not save the project. Please try again.' }
  }
  const row = data?.[0]
  if (!row) return { ok: false, error: 'Project not found.' }
  revalidatePath(`/dashboard/clients/${row.client_id}`, 'layout')
  return { ok: true }
}

export async function deleteProject(id: string, confirmation: string): Promise<ActionResult> {
  if (!isUuid(id)) return { ok: false, error: 'Project not found.' }
  const parsedConfirmation = z.string().max(PROJECT_REF_MAX_LENGTH).safeParse(confirmation)
  if (!parsedConfirmation.success) return { ok: false, error: 'Project reference does not match.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }

  const { data: project, error: verificationError } = await c.supabase
    .from('projects')
    .select('project_ref')
    .eq('id', id)
    .eq('company_id', c.membership.companyId)
    .maybeSingle()
  if (verificationError) return { ok: false, error: 'Could not verify the project. Please try again.' }
  if (!project || project.project_ref !== parsedConfirmation.data) {
    return { ok: false, error: 'Project reference does not match.' }
  }

  const { data, error } = await c.supabase.from('projects').delete().eq('id', id).select('client_id')
  if (error) return { ok: false, error: 'Could not delete the project. Please try again.' }
  const row = data?.[0]
  if (!row) return { ok: false, error: 'Only an owner or admin can delete a project.' }
  revalidatePath(`/dashboard/clients/${row.client_id}`, 'layout')
  revalidatePath('/dashboard')
  return { ok: true }
}
