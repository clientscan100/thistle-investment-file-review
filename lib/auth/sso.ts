import 'server-only'

import type { User } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/server'
import type { SsoErrorCode } from '@/lib/auth/sso-errors'

export type MicrosoftSignInResult = { ok: true } | { ok: false; reason: SsoErrorCode }

const AZURE_ISSUER_RE = /^https:\/\/login\.microsoftonline\.com\/([^/]+)\/v2\.0\/?$/i

function emailDomain(email: string | undefined): string | null {
  if (!email) return null
  const at = email.lastIndexOf('@')
  if (at < 0) return null
  return email.slice(at + 1).toLowerCase().trim()
}

function isTrue(value: unknown): boolean {
  return value === true || value === 1 || value === 'true' || value === '1'
}

/**
 * Reads the tenant and email-verification claims from the Azure identity.
 * identity_data is written by Supabase Auth from the verified Microsoft ID
 * token (unlike user_metadata, the user cannot edit it). Supabase keeps `iss`
 * at the top level and the remaining claims (`tid`, `xms_edov`) in
 * custom_claims.
 */
function readMicrosoftClaims(user: User): { tenantId: string | null; emailVerifiedByTenant: boolean } {
  const identity = (user.identities ?? [])
    .filter((i) => i.provider === 'azure')
    .sort((a, b) => (b.last_sign_in_at ?? '').localeCompare(a.last_sign_in_at ?? ''))[0]

  const data = (identity?.identity_data ?? {}) as Record<string, unknown>
  const custom = (data.custom_claims ?? {}) as Record<string, unknown>

  const tidClaim = typeof custom.tid === 'string' ? custom.tid : null
  const issuerTenant = typeof data.iss === 'string' ? data.iss.match(AZURE_ISSUER_RE)?.[1] ?? null : null

  return {
    tenantId: (tidClaim ?? issuerTenant)?.toLowerCase() ?? null,
    emailVerifiedByTenant: isTrue(custom.xms_edov),
  }
}

/**
 * Gatekeeper for every Microsoft sign-in. This app uses ONE multi-tenant
 * Azure app, so Microsoft will hand us a token from any organisation; the
 * email domain alone proves nothing. A sign-in is accepted only when:
 *   1. a company has SSO switched on for the email's domain,
 *   2. the token was issued by THAT company's saved tenant (`tid`), and
 *   3. Microsoft says the tenant owns the email domain (`xms_edov`).
 * Then the user is auto-provisioned as a member if they have no membership.
 * A suspended/removed membership is never reactivated.
 *
 * Uses the service-role client: a brand-new user is not yet a member, so
 * under RLS they can neither see the company nor insert their own membership.
 * Only call this right after Supabase has verified an 'azure' session.
 */
export async function completeMicrosoftSignIn(user: User): Promise<MicrosoftSignInResult> {
  const domain = emailDomain(user.email)
  if (!domain) return { ok: false, reason: 'unverified_email' }

  let service
  try {
    service = createServiceClient()
  } catch (error) {
    console.error('[sso] Service client unavailable:', (error as Error).message)
    return { ok: false, reason: 'unavailable' }
  }

  const { data: company, error: companyError } = await service
    .from('companies')
    .select('id, sso_tenant_id')
    .eq('sso_enabled', true)
    .ilike('sso_domain', domain)
    .maybeSingle()

  if (companyError) {
    console.error('[sso] Error looking up SSO company for domain', domain, companyError.message)
    return { ok: false, reason: 'unavailable' }
  }
  if (!company) return { ok: false, reason: 'not_enabled' }

  const { tenantId, emailVerifiedByTenant } = readMicrosoftClaims(user)
  const expectedTenant = company.sso_tenant_id?.trim().toLowerCase() ?? null

  if (!tenantId || !expectedTenant || tenantId !== expectedTenant) {
    console.warn('[sso] Rejected sign-in: tenant mismatch for company', company.id, 'user', user.id)
    return { ok: false, reason: 'wrong_tenant' }
  }
  if (!emailVerifiedByTenant) {
    console.warn('[sso] Rejected sign-in: xms_edov not true for user', user.id)
    return { ok: false, reason: 'unverified_email' }
  }

  const { data: existing, error: memberError } = await service
    .from('company_memberships')
    .select('status')
    .eq('company_id', company.id)
    .eq('user_id', user.id)
    .maybeSingle()

  if (memberError) {
    console.error('[sso] Error checking existing membership for user', user.id, memberError.message)
    return { ok: false, reason: 'unavailable' }
  }

  if (existing) {
    return existing.status === 'active' ? { ok: true } : { ok: false, reason: 'access_removed' }
  }

  const { error: insertError } = await service.from('company_memberships').insert({
    company_id: company.id,
    user_id: user.id,
    role: 'member',
    status: 'active',
  })

  if (insertError) {
    // 23505 = a parallel callback inserted the same (company_id, user_id) first.
    if (insertError.code === '23505') return { ok: true }
    console.error('[sso] Failed to provision membership for user', user.id, 'into company', company.id, insertError.message)
    return { ok: false, reason: 'unavailable' }
  }

  const { error: auditError } = await service.from('company_audit_log').insert({
    company_id: company.id,
    actor_user_id: user.id,
    target_user_id: user.id,
    event_type: 'member.added',
    metadata: { source: 'sso', provider: 'azure', domain, role: 'member', email: user.email ?? null },
  })
  if (auditError) {
    console.error('[sso] Audit log insert failed for user', user.id, auditError.message)
  }

  return { ok: true }
}
