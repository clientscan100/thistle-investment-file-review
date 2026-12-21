export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024

export const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
] as const

export type AllowedMimeType = (typeof ALLOWED_MIME_TYPES)[number]

export const ACCEPT_ATTRIBUTE = '.pdf,.png,.jpg,.jpeg,.webp,.docx,.txt'

export function isAllowedMimeType(type: string): type is AllowedMimeType {
  return (ALLOWED_MIME_TYPES as readonly string[]).includes(type)
}

export function fileKindLabel(mime: string) {
  if (mime === 'application/pdf') return 'PDF'
  if (mime.startsWith('image/')) return 'Image'
  if (mime.includes('wordprocessingml')) return 'Word'
  if (mime === 'text/plain') return 'Text'
  return 'File'
}
