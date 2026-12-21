const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const MAX_IDS = 50

export function resultsHref(caseHref: string, documentId: string, uploadedTogether: string[]) {
  const base = `${caseHref}/documents/${documentId}`
  return uploadedTogether.length > 1 ? `${base}?uploaded=${uploadedTogether.slice(0, MAX_IDS).join(',')}` : base
}

export function parseUploadedIds(value: string | string[] | undefined) {
  if (typeof value !== 'string') return []
  return [...new Set(value.split(','))].filter((id) => UUID.test(id)).slice(0, MAX_IDS)
}
