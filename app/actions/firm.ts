'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { z } from 'zod'
import { writeAudit } from '@/lib/audit'
import { passwordProblem } from '@/lib/auth/password-policy'
import { getMembership, getRequestUser, isManager } from '@/lib/auth/session'
import { isDateFormat, isTimeZone } from '@/lib/display-prefs'
import { createServiceClient } from '@/lib/supabase/server'

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string }

const UNEXPECTED = 'Something went wrong. Please try again.'

async function requireManager() {
  const { user } = await getRequestUser()
  const membership = await getMembership()
  if (!user || !membership) return null
  return { user, membership }
}

// ---------------------------------------------------------------------------
// Onboarding
// ---------------------------------------------------------------------------

export async function createFirm(input: { name: string }): Promise<ActionResult> {
  const parsed = z.object({ name: z.string().trim().min(1).max(200) }).safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Please enter a company name.' }

  const { user } = await getRequestUser()
  if (!user) return { ok: false, error: 'Please sign in again.' }
  if (await getMembership()) return { ok: false, error: 'You already belong to a company.' }

  const service = createServiceClient()
  const { data: company, error } = await service
    .from('companies')
    .insert({ name: parsed.data.name, created_by: user.id })
    .select('id')
    .single()
  if (error || !company) {
    console.error('[firm] create failed', error?.message)
    return { ok: false, error: UNEXPECTED }
  }

  const { error: memberError } = await service
    .from('company_memberships')
    .insert({ company_id: company.id, user_id: user.id, role: 'owner', status: 'active' })
  if (memberError) {
    await service.from('companies').delete().eq('id', company.id)
    if (memberError.code === '23505') return { ok: false, error: 'You already belong to a company.' }
    console.error('[firm] owner membership failed', memberError.message)
    return { ok: false, error: UNEXPECTED }
  }

  await writeAudit(service, { companyId: company.id, actorUserId: user.id, targetUserId: user.id, eventType: 'company.created' })
  revalidatePath('/', 'layout')
  return { ok: true }
}

export async function acceptInvitation(token: string): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(token).success) return { ok: false, error: 'This invitation link is not valid.' }

  const { user } = await getRequestUser()
  if (!user?.email) return { ok: false, error: 'Please sign in again.' }

  const service = createServiceClient()
  const { data: invite } = await service
    .from('company_invitations')
    .select('id, company_id, email, role, status, expires_at')
    .eq('token', token)
    .maybeSingle()

  if (!invite || invite.status !== 'pending' || new Date(invite.expires_at) < new Date()) {
    return { ok: false, error: 'This invitation has expired or was withdrawn. Ask your administrator for a new one.' }
  }
  if (invite.email !== user.email.toLowerCase()) {
    return { ok: false, error: `This invitation was sent to ${invite.email}. Sign in with that address to accept it.` }
  }

  const current = await getMembership()
  if (current && current.companyId !== invite.company_id) {
    return { ok: false, error: 'You already belong to another company. Ask that company to remove you first.' }
  }

  if (!current) {
    const { error } = await service
      .from('company_memberships')
      .upsert(
        { company_id: invite.company_id, user_id: user.id, role: invite.role, status: 'active', updated_at: new Date().toISOString() },
        { onConflict: 'company_id,user_id' },
      )
    if (error) {
      console.error('[invite] membership upsert failed', error.message)
      return { ok: false, error: UNEXPECTED }
    }
  }

  await service.from('company_invitations').update({ status: 'accepted' }).eq('id', invite.id)
  await writeAudit(service, {
    companyId: invite.company_id,
    actorUserId: user.id,
    targetUserId: user.id,
    eventType: 'member.joined',
    metadata: { source: 'invitation', role: invite.role },
  })
  revalidatePath('/', 'layout')
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Team management
// ---------------------------------------------------------------------------

export async function inviteMember(input: { email: string; role: 'admin' | 'member' }): Promise<ActionResult<{ link: string }>> {
  const parsed = z
    .object({ email: z.string().trim().toLowerCase().email().max(254), role: z.enum(['admin', 'member']) })
    .safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Please enter a valid email address.' }

  const ctx = await requireManager()
  if (!ctx || !isManager(ctx.membership.role)) return { ok: false, error: 'Only owners and admins can invite people.' }
  if (parsed.data.role === 'admin' && ctx.membership.role !== 'owner') {
    return { ok: false, error: 'Only the owner can invite admins.' }
  }

  const service = createServiceClient()

  const { data: existingProfile } = await service.from('profiles').select('id').eq('email', parsed.data.email).maybeSingle()
  if (existingProfile) {
    const { data: activeMember } = await service
      .from('company_memberships')
      .select('company_id')
      .eq('user_id', existingProfile.id)
      .eq('status', 'active')
      .maybeSingle()
    if (activeMember?.company_id === ctx.membership.companyId) return { ok: false, error: 'That person is already a member.' }
  }

  await service
    .from('company_invitations')
    .update({ status: 'revoked' })
    .eq('company_id', ctx.membership.companyId)
    .eq('email', parsed.data.email)
    .eq('status', 'pending')

  const { data: invite, error } = await service
    .from('company_invitations')
    .insert({ company_id: ctx.membership.companyId, email: parsed.data.email, role: parsed.data.role, invited_by: ctx.user.id })
    .select('token')
    .single()
  if (error || !invite) {
    console.error('[invite] insert failed', error?.message)
    return { ok: false, error: UNEXPECTED }
  }

  await writeAudit(service, {
    companyId: ctx.membership.companyId,
    actorUserId: ctx.user.id,
    eventType: 'invitation.created',
    metadata: { email: parsed.data.email, role: parsed.data.role },
  })

  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host')
  const proto = h.get('x-forwarded-proto') ?? 'https'
  revalidatePath('/dashboard/team')
  return { ok: true, data: { link: `${proto}://${host}/invite/${invite.token}` } }
}

export async function revokeInvitation(id: string): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: UNEXPECTED }
  const ctx = await requireManager()
  if (!ctx || !isManager(ctx.membership.role)) return { ok: false, error: 'Only owners and admins can do that.' }

  const service = createServiceClient()
  const { error } = await service
    .from('company_invitations')
    .update({ status: 'revoked' })
    .eq('id', id)
    .eq('company_id', ctx.membership.companyId)
    .eq('status', 'pending')
  if (error) return { ok: false, error: UNEXPECTED }
  await writeAudit(service, { companyId: ctx.membership.companyId, actorUserId: ctx.user.id, eventType: 'invitation.revoked', metadata: { invitation_id: id } })
  revalidatePath('/dashboard/team')
  return { ok: true }
}

async function loadTarget(companyId: string, userId: string) {
  const service = createServiceClient()
  const { data } = await service
    .from('company_memberships')
    .select('role, status')
    .eq('company_id', companyId)
    .eq('user_id', userId)
    .maybeSingle()
  return { service, target: data }
}

export async function changeMemberRole(input: { userId: string; role: 'admin' | 'member' }): Promise<ActionResult> {
  const parsed = z.object({ userId: z.string().uuid(), role: z.enum(['admin', 'member']) }).safeParse(input)
  if (!parsed.success) return { ok: false, error: UNEXPECTED }
  const ctx = await requireManager()
  if (!ctx || ctx.membership.role !== 'owner') return { ok: false, error: 'Only the owner can change roles.' }
  if (parsed.data.userId === ctx.user.id) return { ok: false, error: "You can't change your own role." }

  const { service, target } = await loadTarget(ctx.membership.companyId, parsed.data.userId)
  if (!target || target.status !== 'active') return { ok: false, error: 'That person is not an active member.' }
  if (target.role === 'owner') return { ok: false, error: "The owner's role can't be changed." }

  const { error } = await service
    .from('company_memberships')
    .update({ role: parsed.data.role, updated_at: new Date().toISOString() })
    .eq('company_id', ctx.membership.companyId)
    .eq('user_id', parsed.data.userId)
  if (error) return { ok: false, error: UNEXPECTED }

  await writeAudit(service, {
    companyId: ctx.membership.companyId,
    actorUserId: ctx.user.id,
    targetUserId: parsed.data.userId,
    eventType: 'member.role_changed',
    metadata: { from: target.role, to: parsed.data.role },
  })
  revalidatePath('/dashboard/team')
  return { ok: true }
}

export async function removeMember(userId: string): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(userId).success) return { ok: false, error: UNEXPECTED }
  const ctx = await requireManager()
  if (!ctx || !isManager(ctx.membership.role)) return { ok: false, error: 'Only owners and admins can remove people.' }
  if (userId === ctx.user.id) return { ok: false, error: "You can't remove yourself." }

  const { service, target } = await loadTarget(ctx.membership.companyId, userId)
  if (!target || target.status !== 'active') return { ok: false, error: 'That person is not an active member.' }
  if (target.role === 'owner') return { ok: false, error: "The owner can't be removed." }
  if (target.role === 'admin' && ctx.membership.role !== 'owner') return { ok: false, error: 'Only the owner can remove admins.' }

  const { error } = await service
    .from('company_memberships')
    .update({ status: 'removed', updated_at: new Date().toISOString() })
    .eq('company_id', ctx.membership.companyId)
    .eq('user_id', userId)
  if (error) return { ok: false, error: UNEXPECTED }

  await writeAudit(service, { companyId: ctx.membership.companyId, actorUserId: ctx.user.id, targetUserId: userId, eventType: 'member.removed', metadata: { role: target.role } })
  revalidatePath('/dashboard/team')
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

function normaliseWebsite(value: string): string | null {
  if (value === '') return null
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`
  try {
    const url = new URL(withScheme)
    if (!url.hostname.includes('.')) return null
    return url.toString().replace(/\/$/, '')
  } catch {
    return null
  }
}

const companyDetailsSchema = z.object({
  name: z.string().trim().min(1, 'Please enter a company name.').max(200),
  frn: z
    .string()
    .trim()
    .regex(/^([0-9]{6,7})?$/, 'The FCA firm reference number (FRN) is 6 or 7 digits.')
    .transform((value) => (value === '' ? null : value)),
  address: z
    .string()
    .trim()
    .max(500, 'The address is too long.')
    .transform((value) => (value === '' ? null : value)),
  phone: z
    .string()
    .trim()
    .max(40)
    .refine((value) => value === '' || /^\+?[0-9 ()\-.]{6,30}$/.test(value), 'Please enter a valid phone number, for example +44 20 7946 0000.')
    .transform((value) => (value === '' ? null : value)),
  website: z
    .string()
    .trim()
    .max(200)
    .refine((value) => value === '' || normaliseWebsite(value) !== null, 'Please enter a website like www.example.co.uk.')
    .transform(normaliseWebsite),
})

export async function updateCompanyDetails(input: {
  name: string
  frn: string
  address: string
  phone: string
  website: string
}): Promise<ActionResult> {
  const parsed = companyDetailsSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Please check the company details.' }
  const ctx = await requireManager()
  if (!ctx || !isManager(ctx.membership.role)) return { ok: false, error: 'Only owners and admins can edit company details.' }

  const service = createServiceClient()
  const { error } = await service
    .from('companies')
    .update({
      name: parsed.data.name,
      frn: parsed.data.frn,
      address: parsed.data.address,
      phone: parsed.data.phone,
      website: parsed.data.website,
      updated_at: new Date().toISOString(),
    })
    .eq('id', ctx.membership.companyId)
  if (error) return { ok: false, error: UNEXPECTED }
  await writeAudit(service, { companyId: ctx.membership.companyId, actorUserId: ctx.user.id, eventType: 'company.details_updated' })
  revalidatePath('/dashboard', 'layout')
  return { ok: true }
}

const SsoSchema = z
  .object({
    enabled: z.boolean(),
    domain: z
      .string()
      .trim()
      .toLowerCase()
      .max(253)
      .regex(/^[a-z0-9.-]+\.[a-z]{2,}$/, 'Enter a domain like yourcompany.co.uk')
      .or(z.literal('')),
    tenantId: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, 'The tenant ID is a GUID from Microsoft Entra')
      .or(z.literal('')),
  })
  .refine((v) => !v.enabled || (v.domain && v.tenantId), { message: 'Enter both the domain and tenant ID before switching SSO on.' })

export async function updateSso(input: { enabled: boolean; domain: string; tenantId: string }): Promise<ActionResult> {
  const parsed = SsoSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? 'Please check the SSO details.' }
  const ctx = await requireManager()
  if (!ctx || ctx.membership.role !== 'owner') return { ok: false, error: 'Only the owner can change Microsoft sign-in settings.' }

  const service = createServiceClient()
  const { error } = await service
    .from('companies')
    .update({
      sso_enabled: parsed.data.enabled,
      sso_domain: parsed.data.domain || null,
      sso_tenant_id: parsed.data.tenantId || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', ctx.membership.companyId)
  if (error) {
    if (error.code === '23505') return { ok: false, error: 'Another company already uses Microsoft sign-in for that domain.' }
    console.error('[sso] update failed', error.message)
    return { ok: false, error: UNEXPECTED }
  }
  await writeAudit(service, {
    companyId: ctx.membership.companyId,
    actorUserId: ctx.user.id,
    eventType: 'company.sso_updated',
    metadata: { enabled: parsed.data.enabled, domain: parsed.data.domain || null },
  })
  revalidatePath('/dashboard/settings')
  return { ok: true }
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === '' ? null : value))

const profileSchema = z.object({
  fullName: z.string().trim().min(1).max(200),
  jobTitle: optionalText(100),
  phone: optionalText(40).refine((value) => value === null || /^\+?[0-9 ()\-.]{6,30}$/.test(value)),
  professionalRegistration: optionalText(60),
})

export async function updateProfile(input: {
  fullName: string
  jobTitle: string
  phone: string
  professionalRegistration: string
}): Promise<ActionResult> {
  const parsed = profileSchema.safeParse(input)
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0]
    if (field === 'phone') return { ok: false, error: 'Please enter a valid phone number, for example +44 7700 900123.' }
    if (field === 'fullName') return { ok: false, error: 'Please enter your name.' }
    return { ok: false, error: 'One of the fields is too long.' }
  }
  const { supabase, user } = await getRequestUser()
  if (!user) return { ok: false, error: 'Please sign in again.' }
  const { error } = await supabase
    .from('profiles')
    .update({
      full_name: parsed.data.fullName,
      job_title: parsed.data.jobTitle,
      phone: parsed.data.phone,
      professional_registration: parsed.data.professionalRegistration,
    })
    .eq('id', user.id)
  if (error) return { ok: false, error: UNEXPECTED }
  revalidatePath('/dashboard', 'layout')
  return { ok: true }
}

export async function updateDisplayPreferences(input: { dateFormat: string; timeZone: string }): Promise<ActionResult> {
  if (!isDateFormat(input.dateFormat) || !isTimeZone(input.timeZone)) return { ok: false, error: 'Please choose from the lists.' }
  const { supabase, user } = await getRequestUser()
  if (!user) return { ok: false, error: 'Please sign in again.' }
  const { error } = await supabase
    .from('profiles')
    .update({ date_format: input.dateFormat, time_zone: input.timeZone })
    .eq('id', user.id)
  if (error) return { ok: false, error: UNEXPECTED }
  revalidatePath('/dashboard', 'layout')
  return { ok: true }
}

export async function updateNotificationPreferences(input: { readFinished: boolean; readFailed: boolean }): Promise<ActionResult> {
  const parsed = z.object({ readFinished: z.boolean(), readFailed: z.boolean() }).safeParse(input)
  if (!parsed.success) return { ok: false, error: UNEXPECTED }
  const { supabase, user } = await getRequestUser()
  if (!user) return { ok: false, error: 'Please sign in again.' }
  const { error } = await supabase
    .from('profiles')
    .update({ notify_read_finished: parsed.data.readFinished, notify_read_failed: parsed.data.readFailed })
    .eq('id', user.id)
  if (error) return { ok: false, error: UNEXPECTED }
  revalidatePath('/dashboard/account')
  return { ok: true }
}

export async function signOut() {
  const { supabase } = await getRequestUser()
  await supabase.auth.signOut()
  revalidatePath('/', 'layout')
}

export async function signOutEverywhere() {
  const { supabase } = await getRequestUser()
  await supabase.auth.signOut({ scope: 'global' })
  revalidatePath('/', 'layout')
}

export async function changePassword(input: { password: string }): Promise<ActionResult> {
  const parsed = z.object({ password: z.string().max(1000) }).safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Please enter a new password.' }
  const { supabase, user } = await getRequestUser()
  if (!user) return { ok: false, error: 'Please sign in again.' }

  const problem = passwordProblem(parsed.data.password, { email: user.email, name: user.user_metadata?.full_name })
  if (problem) return { ok: false, error: problem }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password })
  if (error) {
    if (error.code === 'same_password') return { ok: false, error: 'Choose a password you have not used before.' }
    if (error.code === 'weak_password') return { ok: false, error: 'That password is too easy to guess. Try a longer one.' }
    return { ok: false, error: UNEXPECTED }
  }

  await supabase.auth.signOut({ scope: 'others' })
  return { ok: true }
}
