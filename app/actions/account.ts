'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { writeAudit } from '@/lib/audit'
import { getDeletionImpact } from '@/lib/auth/account-deletion'
import { getRequestUser } from '@/lib/auth/session'
import { createServiceClient } from '@/lib/supabase/server'
import type { ActionResult } from '@/app/actions/firm'

const UNEXPECTED = 'Something went wrong. Please try again.'
const STORAGE_BATCH = 100

/**
 * Permanently deletes the signed-in user's own account. The user must type their email to confirm.
 * - Admin or member: the sign-in and membership go; the company and its data stay.
 * - Owner who is the only active person: the company and all its data go too.
 * - Owner with other active people: refused, so a company is never left without an owner.
 */
export async function deleteAccount(input: { email: string }): Promise<ActionResult> {
  const parsed = z.object({ email: z.string().trim().max(254) }).safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Please type your email address to confirm.' }

  const { supabase, user } = await getRequestUser()
  if (!user) return { ok: false, error: 'Please sign in again.' }
  if (!user.email || parsed.data.email.toLowerCase() !== user.email.toLowerCase()) {
    return { ok: false, error: 'That does not match your email address.' }
  }

  const service = createServiceClient()
  const impact = await getDeletionImpact(service, user.id)

  if (impact.kind === 'blocked-owner') {
    return {
      ok: false,
      error: `You are the owner of ${impact.companyName}, which still has other people in it. Remove them from the Team page first.`,
    }
  }

  if (impact.kind === 'leave-company') {
    await writeAudit(service, {
      companyId: impact.companyId,
      actorUserId: user.id,
      targetUserId: user.id,
      eventType: 'member.account_deleted',
      metadata: { role: impact.role },
    })
  }

  if (impact.kind === 'delete-company') {
    const { data: docs, error: docsError } = await service
      .from('client_documents')
      .select('storage_path')
      .eq('company_id', impact.companyId)
    if (docsError) {
      console.error('[account] could not list company files', docsError.message)
      return { ok: false, error: UNEXPECTED }
    }
    const paths = (docs ?? []).map((d) => d.storage_path as string)
    for (let i = 0; i < paths.length; i += STORAGE_BATCH) {
      const { error } = await service.storage.from('client-documents').remove(paths.slice(i, i + STORAGE_BATCH))
      if (error) {
        console.error('[account] file cleanup failed', error.message)
        return { ok: false, error: UNEXPECTED }
      }
    }
    // Clients, projects, cases, documents, extractions, members, invitations and the audit log all cascade from the company.
    const { error: companyError } = await service.from('companies').delete().eq('id', impact.companyId)
    if (companyError) {
      console.error('[account] company delete failed', companyError.message)
      return { ok: false, error: UNEXPECTED }
    }
  }

  const { error: deleteError } = await service.auth.admin.deleteUser(user.id)
  if (deleteError) {
    console.error('[account] user delete failed', deleteError.message)
    return { ok: false, error: UNEXPECTED }
  }

  // The session now points at a user that no longer exists; clear the cookies. Nothing to report if this fails.
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
  revalidatePath('/', 'layout')
  return { ok: true }
}
