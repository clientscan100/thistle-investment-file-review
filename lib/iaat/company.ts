import { squash } from '@/lib/documents/verify'
import type { Answer, Candidate } from '@/lib/iaat/types'

/** What the company has saved in Company settings that the sheet can use. */
export type CompanyDetails = { name: string; frn: string | null }

const LEGAL_ENDING = /\b(?:limited|ltd|llp|plc)\b/gi

const sameName = (a: string, b: string) => squash(a.replace(LEGAL_ENDING, '')) === squash(b.replace(LEGAL_ENDING, ''))
const sameFrn = (a: string, b: string) => a.replace(/\D/g, '') === b.replace(/\D/g, '')

/**
 * The company's own details are the best answer for the firm rows, because the company knows its own name and FRN.
 * A different value in the documents is kept as another answer and flagged, so a wrong FRN is not missed.
 */
function fromCompany(value: string, found: Answer | undefined, same: (a: string, b: string) => boolean): Answer {
  const different = (found?.candidates ?? []).filter((c) => !same(c.value, value))
  const own: Candidate = { value, evidence: [], note: null }
  if (!different.length) return { status: 'found', value, reason: 'Taken from your Company settings.', candidates: [own], warnings: [] }
  const others = different.map((c) => `"${c.value}"`).join(', ')
  return {
    status: 'conflict',
    value,
    reason: `Taken from your Company settings. The documents give ${others} instead, so check which is right.`,
    candidates: [own, ...different],
    warnings: [],
  }
}

/** Fills the firm name and FRN from the company. A detail the company has not saved is left to what the documents say. */
export function applyCompanyDetails(answers: Record<string, Answer>, company: CompanyDetails) {
  const name = company.name.trim()
  if (name) answers.firm_name = fromCompany(name, answers.firm_name, sameName)
  const frn = company.frn?.trim()
  if (frn) answers.firm_frn = fromCompany(frn, answers.firm_frn, sameFrn)
}
