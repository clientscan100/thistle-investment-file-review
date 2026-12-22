'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getMembership, getRequestUser } from '@/lib/auth/session'
import { ALLOWED_MIME_TYPES, MAX_UPLOAD_BYTES } from '@/lib/documents/constants'
import {
  needsChecking,
  normalizeReport,
  parseBlockChecks,
  type BlockCheck,
  type BlockChecks,
  type ExtractionReport,
} from '@/lib/documents/report'
import { createServiceClient } from '@/lib/supabase/server'
import type { ActionResult } from '@/app/actions/firm'

async function ctx() {
  const { supabase, user } = await getRequestUser()
  const membership = await getMembership()
  if (!user || !membership) return null
  return { supabase, user, membership }
}

const RecordSchema = z.object({
  clientId: z.string().uuid(),
  caseId: z.string().uuid(),
  name: z.string().trim().min(1).max(255),
  storagePath: z.string().max(600),
  mimeType: z.enum(ALLOWED_MIME_TYPES),
  sizeBytes: z.number().int().positive().max(MAX_UPLOAD_BYTES),
})

/** Records a file the browser has already uploaded to the company's storage folder. */
export async function recordUploadedDocument(input: z.input<typeof RecordSchema>): Promise<ActionResult<{ id: string }>> {
  const parsed = RecordSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'That file cannot be uploaded.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }

  const { clientId, caseId, name, storagePath, mimeType, sizeBytes } = parsed.data
  const expectedPrefix = `${c.membership.companyId}/${clientId}/${caseId}/`
  if (!storagePath.startsWith(expectedPrefix) || storagePath.includes('..')) {
    return { ok: false, error: 'That file cannot be uploaded.' }
  }

  const { data, error } = await c.supabase
    .from('client_documents')
    .insert({
      client_id: clientId,
      case_id: caseId,
      company_id: c.membership.companyId,
      uploaded_by: c.user.id,
      name,
      storage_path: storagePath,
      mime_type: mimeType,
      size_bytes: sizeBytes,
    })
    .select('id')
    .single()
  if (error || !data) {
    console.error('[documents] record failed', error?.message)
    await c.supabase.storage.from('client-documents').remove([storagePath])
    return { ok: false, error: 'Could not save the document. Please try again.' }
  }
  revalidatePath(`/dashboard/clients/${clientId}/cases/${caseId}`)
  return { ok: true, data: { id: data.id } }
}

export async function getDocumentUrl(id: string): Promise<ActionResult<{ url: string; name: string; mimeType: string }>> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: 'Document not found.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }

  const { data: doc } = await c.supabase.from('client_documents').select('storage_path, name, mime_type').eq('id', id).maybeSingle()
  if (!doc) return { ok: false, error: 'Document not found.' }
  const { data, error } = await c.supabase.storage.from('client-documents').createSignedUrl(doc.storage_path, 300)
  if (error || !data) return { ok: false, error: 'Could not open the document.' }
  return { ok: true, data: { url: data.signedUrl, name: doc.name, mimeType: doc.mime_type } }
}

export async function getDocumentText(id: string): Promise<ActionResult<{ text: string }>> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: 'Document not found.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }
  const { data: doc } = await c.supabase.from('client_documents').select('content_markdown').eq('id', id).maybeSingle()
  if (!doc) return { ok: false, error: 'Document not found.' }
  return { ok: true, data: { text: doc.content_markdown ?? '' } }
}

const CheckSchema = z.object({
  documentId: z.string().uuid(),
  blockIds: z.array(z.number().int().nonnegative()).min(1).max(2000),
  checked: z.boolean(),
})

/** Marks sections as checked against the original file, or takes the mark off again. Records who did it and when. */
export async function setBlocksChecked(input: z.input<typeof CheckSchema>): Promise<ActionResult<{ checks: BlockChecks }>> {
  const parsed = CheckSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Those sections cannot be updated.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }

  const { documentId, checked } = parsed.data
  const ids = [...new Set(parsed.data.blockIds)]

  // Read through the user's own client so row security confirms the document is in their company.
  const { data: doc } = await c.supabase
    .from('client_documents')
    .select('id, company_id, client_id, case_id, extraction_status, extraction_report')
    .eq('id', documentId)
    .maybeSingle()
  if (!doc || doc.company_id !== c.membership.companyId) return { ok: false, error: 'Document not found.' }
  if (doc.extraction_status !== 'done' || !doc.extraction_report) {
    return { ok: false, error: 'This document is being read again. Try again once it has finished.' }
  }

  // Only sections that actually need checking can be signed off, so the count cannot be changed by a made-up id.
  if (checked) {
    const flagged = new Set(
      normalizeReport(doc.extraction_report as ExtractionReport)
        .blocks.filter(needsChecking)
        .map((b) => b.id),
    )
    if (!ids.every((id) => flagged.has(id))) return { ok: false, error: 'Those sections cannot be marked as checked.' }
  }

  const { data: profile } = await c.supabase.from('profiles').select('full_name, email').eq('id', c.user.id).maybeSingle()
  const entry: BlockCheck = {
    by: c.user.id,
    name: profile?.full_name || profile?.email || c.user.email || 'A team member',
    at: new Date().toISOString(),
  }

  const { data, error } = await createServiceClient().rpc('set_block_checks', {
    p_document: documentId,
    p_company: c.membership.companyId,
    p_ids: ids.map(String),
    p_checked: checked,
    p_entry: entry,
  })
  if (error || data === null || data === undefined) {
    console.error('[documents] set checks failed', error?.message)
    return { ok: false, error: 'Could not save that. Please try again.' }
  }

  revalidatePath(`/dashboard/clients/${doc.client_id}/cases/${doc.case_id}/documents/${documentId}`)
  revalidatePath(`/dashboard/clients/${doc.client_id}/cases/${doc.case_id}`)
  return { ok: true, data: { checks: parseBlockChecks(data) } }
}

export async function deleteDocument(id: string): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: 'Document not found.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }

  const { data, error } = await c.supabase.from('client_documents').delete().eq('id', id).select('storage_path, client_id, case_id')
  if (error) return { ok: false, error: 'Could not delete the document.' }
  const row = data?.[0]
  if (!row) return { ok: false, error: 'Document not found.' }
  const { error: storageError } = await c.supabase.storage.from('client-documents').remove([row.storage_path])
  if (storageError) console.error('[documents] storage cleanup failed', storageError.message)
  revalidatePath(`/dashboard/clients/${row.client_id}/cases/${row.case_id}`)
  return { ok: true }
}
