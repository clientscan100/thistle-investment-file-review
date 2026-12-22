export const DOCUMENT_TYPES = [
  'suitability_report',
  'fact_find',
  'meeting_notes',
  'risk_questionnaire',
  'illustration',
  'research',
  'client_agreement',
  'fee_agreement',
  'other',
] as const

export type DocumentType = (typeof DOCUMENT_TYPES)[number]

/** Thistle's file naming convention, from the "Additional Specification Notes" tab. */
export const DOCUMENT_TYPE_LABEL: Record<DocumentType, string> = {
  suitability_report: 'Suitability Report',
  fact_find: 'Fact Find',
  meeting_notes: 'Meeting Notes',
  risk_questionnaire: 'Risk Profile Questionnaire',
  illustration: 'Illustration',
  research: 'Research',
  client_agreement: 'Client Agreement',
  fee_agreement: 'Fee Agreement',
  other: 'Other',
}

const NAME_PATTERNS: [RegExp, DocumentType][] = [
  [/suitab|recommendation|switch report|advice report/i, 'suitability_report'],
  [/fact.?find|\bkyc\b|\bcfr\b/i, 'fact_find'],
  [/meeting|file note|attendance/i, 'meeting_notes'],
  [/risk.*(profile|question)|attitude to risk|\batr\b/i, 'risk_questionnaire'],
  [/illustration|\bkfi\b/i, 'illustration'],
  [/fee agreement|fee schedule/i, 'fee_agreement'],
  [/client agreement|terms of business/i, 'client_agreement'],
  [/key features|fact ?sheet|brochure/i, 'other'],
  [/research|\briy\b|performance|comparison|cashflow|scatter|\bfe\b/i, 'research'],
]

const OPENING_PATTERNS: [RegExp, DocumentType][] = [
  [/suitability report|recommendation report/i, 'suitability_report'],
  [/fact find/i, 'fact_find'],
  [/meeting note|file note/i, 'meeting_notes'],
  [/risk profil|attitude to risk questionnaire/i, 'risk_questionnaire'],
  [/illustration/i, 'illustration'],
  [/fee agreement/i, 'fee_agreement'],
  [/client agreement|terms of business/i, 'client_agreement'],
]

const OPENING_LENGTH = 600

/** A starting point only: the auditor confirms or changes it before anything is filled in. */
export function suggestDocumentType(name: string, content: string | null): DocumentType {
  const byName = NAME_PATTERNS.find(([pattern]) => pattern.test(name))
  if (byName) return byName[1]
  const opening = (content ?? '').slice(0, OPENING_LENGTH)
  return OPENING_PATTERNS.find(([pattern]) => pattern.test(opening))?.[1] ?? 'other'
}

/** "Fact Find", or "Illustration 1" and "Illustration 2" when there are several of a type. */
export function labelDocuments<T extends { name: string; type: DocumentType }>(documents: T[]): (T & { label: string })[] {
  const counts = new Map<DocumentType, number>()
  for (const d of documents) counts.set(d.type, (counts.get(d.type) ?? 0) + 1)
  const seen = new Map<DocumentType, number>()
  return documents.map((d) => {
    if (d.type === 'other') return { ...d, label: d.name.replace(/\.[a-z0-9]+$/i, '') }
    const n = (seen.get(d.type) ?? 0) + 1
    seen.set(d.type, n)
    const label = DOCUMENT_TYPE_LABEL[d.type]
    return { ...d, label: (counts.get(d.type) ?? 0) > 1 ? `${label} ${n}` : label }
  })
}
