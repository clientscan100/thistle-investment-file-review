'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getMembership, getRequestUser } from '@/lib/auth/session'
import { ALLOWED_MIME_TYPES, MAX_UPLOAD_BYTES } from '@/lib/documents/constants'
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
