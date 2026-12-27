import 'server-only'

import { UserFacingError } from '@/lib/documents/errors'
import { squash } from '@/lib/documents/verify'
import { mapLimit } from '@/lib/documents/vision'
import { askFields, askProducts, type AskContext, type RawAnswer } from '@/lib/iaat/ask'
import { applyCompanyDetails, type CompanyDetails } from '@/lib/iaat/company'
import { CASE_FIELDS, MAX_PRODUCTS, PRODUCT_FIELDS, productKey, type FieldDef } from '@/lib/iaat/fields'
import { askExisting, resolveExisting, type RawExisting } from '@/lib/iaat/existing'
import { askExpenditure, resolveExpenditure, type RawExpenditure } from '@/lib/iaat/expenditure'
import { askObjectives, resolveObjectives, type RawObjectives } from '@/lib/iaat/objectives'
import { applyInsistentRule, applyKycRule, applyMeetingNoteRule, applyRiskToolRule, crossCheck, markNotNeeded, partnerNotNeeded, resolveAnswer } from '@/lib/iaat/resolve'
import { documentsForPrompt, locateQuote, prepareDocuments, type StoredDocument } from '@/lib/iaat/sources'
import { addTotalInitialCharge, askSummary, noSummary, resolveSummary, type RawSummary } from '@/lib/iaat/summary'
import type { Answer, IaatResult, Product, SheetProgress, Summary } from '@/lib/iaat/types'

/** About 200,000 tokens, which leaves room for the questions and answers. */
const MAX_CHARACTERS = 700_000

/** Small groups answered side by side finish sooner than one long answer, and get more attention per question. */
const GROUP_SIZE = 7
const CONCURRENCY = 12

type Group = { fields: FieldDef[]; product?: number; secondReader?: boolean }

function toGroups(fields: FieldDef[], options: Omit<Group, 'fields'> = {}): Group[] {
  const count = Math.ceil(fields.length / GROUP_SIZE)
  const size = Math.ceil(fields.length / count)
  return Array.from({ length: count }, (_, i) => ({ ...options, fields: fields.slice(i * size, (i + 1) * size) }))
}

const isSecondRead = (f: FieldDef) => f.importance === 'essential' && f.kind !== 'text' && f.id !== 'kyc_date'

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'product'

/**
 * Gives each product a lasting id. A product also found in the previous run keeps its id, so the auditor's decisions
 * stay with the right product even if the order changes.
 */
export function matchProducts(found: { name: string; provider: string }[], previous: Product[]): Product[] {
  const free = [...previous]
  const take = (test: (p: Product) => boolean) => {
    const matches = free.filter(test)
    if (matches.length !== 1) return undefined
    free.splice(free.indexOf(matches[0]), 1)
    return matches[0].id
  }
  const exact = found.map((f) => take((p) => squash(p.name) === squash(f.name)))
  const used = new Set(previous.map((p) => p.id))
  return found.map((f, i) => {
    const provider = squash(f.provider)
    let id = exact[i] ?? (provider ? take((p) => squash(p.name).includes(provider)) : undefined)
    if (!id) {
      const base = slug(f.name)
      id = base
      for (let n = 2; used.has(id); n += 1) id = `${base}-${n}`
      used.add(id)
    }
    return { id, name: f.name }
  })
}

export async function fillSheet(
  stored: StoredDocument[],
  options: { client: string; company?: CompanyDetails; previousProducts: Product[]; signal: AbortSignal; onProgress: (progress: SheetProgress) => void },
): Promise<IaatResult> {
  const documents = await prepareDocuments(stored)
  const text = documentsForPrompt(documents)
  if (text.length > MAX_CHARACTERS) {
    throw new UserFacingError('These documents are too long to read together. Leave out any that are not needed and try again.')
  }
  const ctx: AskContext = { documents: text, client: options.client, signal: options.signal }

  // Asked on its own first: it stores the documents in the AI's cache, so every later question is faster and cheaper.
  options.onProgress({ done: 0, total: 0 })
  const productsRaw = await askProducts(ctx)
  // A product only counts if the words recommending it are in a document.
  const confirmed = productsRaw.filter((p) => p.quotes.some((q) => locateQuote(documents, q.document, q.page, q.quote)))
  const products = matchProducts(confirmed, options.previousProducts)
  const shown = products.slice(0, MAX_PRODUCTS)

  let done = 0
  let total = 0
  async function runAll(jobs: (() => Promise<void>)[]): Promise<void> {
    total += jobs.length
    options.onProgress({ done, total })
    await mapLimit(jobs, CONCURRENCY, async (job) => {
      await job()
      done += 1
      options.onProgress({ done, total })
    })
  }
  const askGroups = (groups: Group[]) =>
    groups.map((g) => async () => {
      const product = g.product === undefined ? undefined : confirmed[g.product]
      const otherProducts = product && confirmed.filter((o) => o !== product).map((o) => o.name)
      const found = await askFields(ctx, g.fields, { product, otherProducts, secondReader: g.secondReader })
      const store = g.secondReader ? secondRaw : firstRaw
      for (const [id, answer] of found) store.set(g.product === undefined ? id : productKey(id, shown[g.product].id), answer)
    })

  const firstRaw = new Map<string, RawAnswer>()
  const secondRaw = new Map<string, RawAnswer>()
  const isPartnerField = (f: FieldDef) => f.section === 'partner' || f.section === 'partner_finances' || f.about === 'partner'
  const caseFields = CASE_FIELDS.filter((f) => !isPartnerField(f) && !f.reader)
  const objectives: RawObjectives[] = []
  const expenditure: RawExpenditure[] = []
  const existing: RawExisting[] = []
  const hasReport = documents.some((d) => d.type === 'suitability_report')
  let summaryRaw: RawSummary | null = null
  let summaryFailed = false
  await runAll([
    // The longest answers go first so they do not hold up the end of the run.
    ...(hasReport
      ? [
          async () => {
            try {
              summaryRaw = await askSummary(ctx, shown.map((p) => p.name))
            } catch (error) {
              // The summary is one tab of the sheet, so a failure here should not throw away every other answer.
              if (options.signal.aborted || error instanceof UserFacingError) throw error
              summaryFailed = true
            }
          },
        ]
      : []),
    ...[0, 1].flatMap((reader) => [
      async () => void (expenditure[reader] = await askExpenditure(ctx, reader === 1)),
      async () => void (objectives[reader] = await askObjectives(ctx, reader === 1)),
      async () => void (existing[reader] = await askExisting(ctx, reader === 1)),
    ]),
    ...askGroups([
      ...toGroups(caseFields),
      ...toGroups(caseFields.filter(isSecondRead), { secondReader: true }),
      ...shown.flatMap((_, product) => [
        ...toGroups(PRODUCT_FIELDS, { product }),
        ...toGroups(PRODUCT_FIELDS.filter(isSecondRead), { product, secondReader: true }),
      ]),
    ]),
  ])

  const answers: Record<string, Answer> = {}
  const resolve = (f: FieldDef, key: string) => {
    answers[key] = resolveAnswer(f, firstRaw.get(key), secondRaw.get(key), documents)
  }
  for (const f of caseFields) resolve(f, f.id)
  if (options.company) applyCompanyDetails(answers, options.company)

  const partnerFields = CASE_FIELDS.filter(isPartnerField)
  if (answers.life_basis.value === 'Single') {
    for (const f of partnerFields) answers[f.id] = partnerNotNeeded()
  } else {
    await runAll(askGroups([...toGroups(partnerFields), ...toGroups(partnerFields.filter(isSecondRead), { secondReader: true })]))
    for (const f of partnerFields) resolve(f, f.id)
  }
  for (const p of shown) for (const f of PRODUCT_FIELDS) resolve(f, productKey(f.id, p.id))

  resolveObjectives(objectives[0], objectives[1], documents, answers)
  resolveExpenditure(expenditure[0], expenditure[1], documents, answers)
  resolveExisting(existing[0], existing[1], documents, answers)
  applyRiskToolRule(answers, documents)
  answers.kyc_date = applyKycRule(answers.kyc_date, answers.advice_date.value, documents)
  answers.meeting_note_date = applyMeetingNoteRule(answers.meeting_note_date, answers.advice_date.value, documents)
  answers.insistent = applyInsistentRule(answers.insistent, documents)
  const productIds = shown.map((p) => p.id)
  markNotNeeded(answers, productIds)
  crossCheck(answers, productIds, new Date().toISOString().slice(0, 10))

  let summary: Summary
  if (!hasReport) summary = noSummary('There is no Suitability Report in this case, so no summary was written.')
  else if (summaryFailed || !summaryRaw) summary = noSummary('The summary could not be written. Fill the sheet in again to try again.')
  else summary = addTotalInitialCharge(resolveSummary(summaryRaw, documents, shown), answers.initial_pounds, documents)

  return {
    version: 1,
    documents: documents.map(({ id, name, type, label, readAt }) => ({ id, name, type, label, readAt })),
    products: shown,
    extraProducts: products.slice(MAX_PRODUCTS).map((p) => p.name),
    answers,
    summary,
  }
}
