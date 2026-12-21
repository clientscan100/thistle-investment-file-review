'use server'

import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { getMembership, getRequestUser } from '@/lib/auth/session'
import type { StoredDataPoints } from '@/lib/documents/extract'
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
  name: z.string().trim().min(1).max(255),
  storagePath: z.string().max(600),
  mimeType: z.enum(ALLOWED_MIME_TYPES),
  sizeBytes: z.number().int().positive().max(MAX_UPLOAD_BYTES),
})

/** Records a file the browser has already uploaded to the firm's storage folder. */
export async function recordUploadedDocument(input: z.input<typeof RecordSchema>): Promise<ActionResult<{ id: string }>> {
  const parsed = RecordSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'That file cannot be uploaded.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }

  const { clientId, name, storagePath, mimeType, sizeBytes } = parsed.data
  const expectedPrefix = `${c.membership.companyId}/${clientId}/`
  if (!storagePath.startsWith(expectedPrefix) || storagePath.includes('..')) {
    return { ok: false, error: 'That file cannot be uploaded.' }
  }

  const { data, error } = await c.supabase
    .from('client_documents')
    .insert({
      client_id: clientId,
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
  revalidatePath(`/dashboard/clients/${clientId}`)
  return { ok: true, data: { id: data.id } }
}

export async function getDocumentUrl(id: string): Promise<ActionResult<{ url: string }>> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: 'Document not found.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }

  const { data: doc } = await c.supabase.from('client_documents').select('storage_path').eq('id', id).maybeSingle()
  if (!doc) return { ok: false, error: 'Document not found.' }
  const { data, error } = await c.supabase.storage.from('client-documents').createSignedUrl(doc.storage_path, 300)
  if (error || !data) return { ok: false, error: 'Could not open the document.' }
  return { ok: true, data: { url: data.signedUrl } }
}

export async function deleteDocument(id: string): Promise<ActionResult> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: 'Document not found.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }

  const { data, error } = await c.supabase.from('client_documents').delete().eq('id', id).select('storage_path, client_id')
  if (error) return { ok: false, error: 'Could not delete the document.' }
  const row = data?.[0]
  if (!row) return { ok: false, error: 'Document not found.' }
  const { error: storageError } = await c.supabase.storage.from('client-documents').remove([row.storage_path])
  if (storageError) console.error('[documents] storage cleanup failed', storageError.message)
  revalidatePath(`/dashboard/clients/${row.client_id}`)
  return { ok: true }
}

const UpdatePointSchema = z.object({
  documentId: z.string().uuid(),
  key: z.string().regex(/^[a-z0-9_.]+$/).max(100),
  value: z.string().max(2000),
})

/** Saves a person's correction to one extracted value. Corrections survive a re-read. */
export async function updateDataPoint(input: z.input<typeof UpdatePointSchema>): Promise<ActionResult> {
  const parsed = UpdatePointSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'That value cannot be saved.' }
  const c = await ctx()
  if (!c) return { ok: false, error: 'Please sign in again.' }
  const { documentId, key } = parsed.data
  const value = parsed.data.value.trim() || null

  const [{ data: def }, { data: doc }] = await Promise.all([
    c.supabase.from('data_point_definitions').select('key').eq('key', key).maybeSingle(),
    c.supabase.from('client_documents').select('data_points, client_id').eq('id', documentId).maybeSingle(),
  ])
  if (!def || !doc) return { ok: false, error: 'That value cannot be saved.' }

  const points = (doc.data_points ?? {}) as StoredDataPoints
  const previous = points[key]
  points[key] = {
    value,
    confidence: null,
    evidence: previous?.evidence ?? null,
    page: previous?.page ?? null,
    edited: true,
  }

  const { error } = await c.supabase.from('client_documents').update({ data_points: points }).eq('id', documentId)
  if (error) return { ok: false, error: 'Could not save the value.' }
  revalidatePath(`/dashboard/clients/${doc.client_id}/documents/${documentId}`)
  return { ok: true }
}
