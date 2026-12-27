import 'server-only'

import { z } from 'zod'
import { squash } from '@/lib/documents/verify'
import { ask, QuoteSchema, type AskContext } from '@/lib/iaat/ask'
import { locateQuote, type SourceDocument } from '@/lib/iaat/sources'
import type { Answer, Evidence, Product, Summary, SummaryGroup, SummaryPoint } from '@/lib/iaat/types'

const PointSchema = z.object({
  text: z.string().describe('One plain sentence that says what the report says'),
  quotes: z.array(QuoteSchema),
})

const SummarySchema = z.object({
  overview: z.array(PointSchema),
  products: z.array(z.object({ product: z.string(), points: z.array(PointSchema) })),
  other: z.array(PointSchema),
})

export type RawSummary = z.infer<typeof SummarySchema>
type RawPoint = z.infer<typeof PointSchema>

function question(productNames: string[]) {
  const list = productNames.length ? productNames.map((n) => `- ${n}`).join('\n') : '- (none were found)'
  return `Write a short summary of the recommendations the Suitability Report makes, for an auditor who has not read it. Use ONLY the Suitability Report. Ignore every other document.

Write each point as one plain sentence, in the third person and UK English, that states what the report says. Never give your own view of whether the advice is suitable or good. Do not add anything the report does not say. Copy every figure, date and name exactly as the report writes it. Each sentence needs one to three quotes from the report that support it, and every figure in the sentence must be inside one of its quotes. Keep each sentence under 300 characters.

overview: two or three sentences. Who the advice is for, what the advice is overall, and the main reason the report gives.

products: one entry for each product in this list, with "product" copied exactly as written here. Leave an entry out if the report does not say enough about that product.
${list}
For each product, in this order and only where the report says it: what is being done (a new plan, a transfer or a switch, and from which existing plan), how much is going in (a lump sum or regular amount), the reasons the report gives for choosing it, and the risks, charges or warnings the report states for it.

other: any other point the report stresses to the client that is not about one product, such as the ongoing service, a warning about the overall plan, or something the client must do. Leave this empty if there is none.`
}

export function askSummary(ctx: AskContext, productNames: string[]): Promise<RawSummary> {
  return ask(ctx, question(productNames), SummarySchema, 'recommendation summary')
}

export const noSummary = (reason: string): Summary => ({ status: 'not_found', reason, overview: [], products: [], other: [], warnings: [] })

const FIGURE = /\d[\d,]*(?:\.\d+)?/g
const figures = (text: string) => (text.match(FIGURE) ?? []).map((f) => f.replace(/,/g, '').replace(/\.0+$/, ''))

/** Every number in a sentence must be in the words quoted for it, so the summary cannot make up a figure. */
function figuresAreQuoted(text: string, evidence: Evidence[]) {
  const quoted = new Set(evidence.flatMap((e) => figures(e.quote)))
  return figures(text).every((f) => quoted.has(f))
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)

const wholePounds = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 })
const exactPounds = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' })

/**
 * The total initial charge is often a sum of parts the report gives per product, so the model that writes the summary
 * tends to leave it out. It is taken from the checked "Initial advice charge (£)" answer instead, with that answer's quotes
 * from the Suitability Report as its source. Nothing is added when the summary already states the figure.
 */
export function addTotalInitialCharge(summary: Summary, answer: Answer | undefined, documents: SourceDocument[]): Summary {
  if (summary.status !== 'found' || !answer || answer.value === null) return summary
  if (answer.status !== 'found' && answer.status !== 'worked_out') return summary
  const amount = Number(answer.value)
  if (!Number.isFinite(amount) || amount <= 0) return summary

  const points = [...summary.overview, ...summary.products.flatMap((g) => g.points), ...summary.other]
  if (points.some((p) => figures(p.text).some((f) => Number(f) === amount))) return summary

  const reports = new Set(documents.filter((d) => d.type === 'suitability_report').map((d) => d.id))
  const evidence = (answer.candidates[0]?.evidence ?? []).filter((e) => reports.has(e.documentId))
  if (!evidence.length) return summary

  const shown = (Number.isInteger(amount) ? wholePounds : exactPounds).format(amount)
  const lead = answer.status === 'worked_out' ? 'The initial advice charges in the report add up to' : 'The report gives the total initial advice charge as'
  return { ...summary, other: [{ text: `${lead} ${shown}.`, evidence }, ...summary.other] }
}

export function resolveSummary(raw: RawSummary, documents: SourceDocument[], products: Product[]): Summary {
  const reports = new Set(documents.filter((d) => d.type === 'suitability_report').map((d) => d.id))
  let dropped = 0

  const keep = (points: RawPoint[]): SummaryPoint[] =>
    points.flatMap((p) => {
      const text = p.text.trim()
      if (!text) return []
      const evidence = p.quotes
        .map((q) => locateQuote(documents, q.document, q.page, q.quote))
        .filter((e): e is Evidence => e !== null && reports.has(e.documentId))
      if (!evidence.length || !figuresAreQuoted(text, evidence)) {
        dropped += 1
        return []
      }
      return [{ text, evidence }]
    })

  const matches = (name: string, product: Product) => {
    const [a, b] = [squash(name), squash(product.name)]
    return a !== '' && (a === b || a.includes(b) || b.includes(a))
  }
  const covered = new Set<string>()
  const groups: (SummaryGroup & { order: number })[] = []
  const warnings: string[] = []
  for (const entry of raw.products) {
    const points = keep(entry.points)
    if (!points.length) continue
    const index = products.findIndex((p) => !covered.has(p.id) && matches(entry.product, p))
    if (index >= 0) {
      covered.add(products[index].id)
      groups.push({ productId: products[index].id, heading: `Product ${index + 1}: ${products[index].name}`, points, order: index })
    } else {
      warnings.push(`The summary covers "${entry.product.trim()}", which is not in the list of recommended products.`)
      groups.push({ productId: null, heading: entry.product.trim() || 'Another product', points, order: products.length })
    }
  }
  for (const p of products) if (!covered.has(p.id)) warnings.push(`No summary was confirmed for ${p.name}.`)
  if (dropped) {
    warnings.push(
      `${dropped} summary ${plural(dropped, 'sentence was', 'sentences were')} left out because the words quoted for ${plural(dropped, 'it', 'them')} were not in the Suitability Report or did not contain ${plural(dropped, 'its', 'their')} figures.`,
    )
  }

  const overview = keep(raw.overview)
  const other = keep(raw.other)
  const sorted = groups.sort((a, b) => a.order - b.order).map(({ order: _order, ...g }) => g)
  if (!overview.length && !sorted.length && !other.length) {
    return { ...noSummary('A summary could not be confirmed from the words in the Suitability Report.'), warnings }
  }
  return { status: 'found', reason: null, overview, products: sorted, other, warnings }
}
