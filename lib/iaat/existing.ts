import 'server-only'

import { z } from 'zod'
import { squash } from '@/lib/documents/verify'
import { ask, QuoteSchema, SECOND_READER, type AskContext, type RawAnswer } from '@/lib/iaat/ask'
import { EXISTING_COUNT_ID, existingId, FIELD_BY_ID, MAX_EXISTING, type FieldDef } from '@/lib/iaat/fields'
import { blankAnswer, resolveAnswer } from '@/lib/iaat/resolve'
import type { SourceDocument } from '@/lib/iaat/sources'
import type { Answer } from '@/lib/iaat/types'

const Detail = z.object({
  value: z.string().nullable().describe('The answer, or null when no document records it'),
  quotes: z.array(QuoteSchema),
})

const FIELD_NAMES = ['type', 'owner', 'provider', 'workplace', 'fund_value', 'transfer_value', 'ongoing', 'exit', 'guarantees', 'benefits', 'into_type', 'into_provider'] as const
type FieldName = (typeof FIELD_NAMES)[number]

const ExistingSchema = z.object({
  products: z.array(
    z.object({
      name: z.string().describe('The existing product as the documents name it'),
      type: Detail,
      owner: Detail,
      provider: Detail,
      workplace: Detail,
      fund_value: Detail,
      transfer_value: Detail,
      ongoing: Detail,
      exit: Detail,
      guarantees: Detail,
      benefits: Detail,
      into_type: Detail,
      into_provider: Detail,
    }),
  ),
})

export type RawExisting = z.infer<typeof ExistingSchema>
type RawProduct = RawExisting['products'][number]

const describe = (name: FieldName) => {
  const f = FIELD_BY_ID.get(existingId(1, name))!
  const options = f.options ? ` Allowed options: ${f.options.join(' | ')}${f.allowOffList ? ', or the document\'s own wording if none fits' : ''}.` : ''
  return `- ${name}: ${f.label.replace(/^Product 1: /, '')} (${f.kind}). ${f.guidance}${options}`
}

const QUESTION = `List every EXISTING product the adviser recommends the client moves money OUT of (switches, transfers, replaces or cashes in), in the order the report gives them.

- One entry per existing product plan or wrapper. Funds inside a plan are not separate products. If several plans are moved into one new product, list each old plan on its own.
- Cash in a bank, building society or savings account is only an existing product being moved when the report says the account or holding is closed, transferred or cashed in (for example "cashes in her Premium Bonds"). Taking an amount out of a savings or cash balance to pay into a new product is where the money comes from, not a product being left: the account stays open, so leave it out, even when the amount is named.
- Leave out existing products that stay as they are, including any the report says the client will "keep", products that were looked at but not moved, and the new products being recommended.
- Return an empty list when no existing product is being left.

For each product give every detail below as a value with its quotes. When no document records a detail, give value null and no quotes. Never fill a gap with a typical value.

${FIELD_NAMES.map(describe).join('\n')}`

export function askExisting(ctx: AskContext, secondReader: boolean): Promise<RawExisting> {
  return ask(ctx, secondReader ? `${SECOND_READER}\n\n${QUESTION}` : QUESTION, ExistingSchema, `existing products${secondReader ? ' (second reader)' : ''}`)
}

const rawAnswer = (id: string, detail: RawProduct[FieldName]): RawAnswer =>
  detail.value?.trim()
    ? { id, outcome: 'stated', values: [{ value: detail.value, quotes: detail.quotes, note: null }], reason: null }
    : { id, outcome: 'not_found', values: [], reason: null }

/** The same plan in the second reader's list is the one from the same provider, preferring the same type. */
function pairUp(first: RawProduct[], second: RawProduct[]): (RawProduct | undefined)[] {
  const free = [...second]
  return first.map((p) => {
    const provider = squash(p.provider.value ?? '')
    const name = squash(p.name)
    const sameProvider = free.filter((o) => {
      const other = squash(o.provider.value ?? '')
      const otherName = squash(o.name)
      return (provider.length >= 4 && other.length >= 4 && (provider.includes(other) || other.includes(provider))) || (name.length >= 4 && (name === otherName || name.includes(otherName) || otherName.includes(name)))
    })
    const match = sameProvider.find((o) => squash(o.type.value ?? '') === squash(p.type.value ?? '')) ?? sameProvider[0]
    if (match) free.splice(free.indexOf(match), 1)
    return match
  })
}

type Resolved = { answers: Map<FieldName, Answer>; name: string; secondMissing: boolean }

function resolveProduct(slot: number, first: RawProduct | undefined, second: RawProduct | undefined, documents: SourceDocument[]): Resolved {
  const answers = new Map<FieldName, Answer>()
  for (const name of FIELD_NAMES) {
    const id = existingId(slot, name)
    const field: FieldDef = FIELD_BY_ID.get(id)!
    answers.set(name, resolveAnswer(field, first && rawAnswer(id, first[name]), second && rawAnswer(id, second[name]), documents))
  }
  return { answers, name: (first ?? second)!.name, secondMissing: Boolean(first) && !second }
}

const SAVINGS_WORDING = /premium bonds?|\bns\s*&\s*i\b|national savings|savings (?:account|bond|certificate)|cash isa|deposit account|building society|\bcash (?:savings|deposit)|fixed[- ]rate bond|\bbank account\b/i

/** A savings or NS&I holding is not an investment product, so counting it as switched out needs a second look. */
const isSavingsProduct = (r: Resolved) =>
  SAVINGS_WORDING.test([r.name, r.answers.get('type')!.value, r.answers.get('provider')!.value].filter(Boolean).join(' '))

const hasProduct = (r: Resolved) => r.answers.get('provider')!.value !== null || r.answers.get('type')!.value !== null

export function resolveExisting(first: RawExisting, second: RawExisting, documents: SourceDocument[], answers: Record<string, Answer>): number {
  const fromSecond = !first.products.length && second.products.length > 0
  const lead = fromSecond ? second.products : first.products
  const partners = fromSecond ? lead.map(() => undefined) : pairUp(lead, second.products)

  const resolved = lead.map((p, i) => resolveProduct(i + 1, fromSecond ? undefined : p, fromSecond ? p : partners[i], documents)).filter(hasProduct)
  // The slot numbers used for resolving only decide which field definitions apply, so every product can be renumbered.
  const shown = resolved.slice(0, MAX_EXISTING)

  const unseen = fromSecond ? [] : second.products.filter((o) => !partners.includes(o) && (o.provider.value || o.type.value))

  for (let slot = 1; slot <= MAX_EXISTING; slot += 1) {
    const product = shown[slot - 1]
    for (const name of FIELD_NAMES) {
      const id = existingId(slot, name)
      if (!product) {
        const reason = shown.length ? `Only ${shown.length} existing ${shown.length === 1 ? 'product was' : 'products were'} found.` : 'No existing product was found.'
        answers[id] = blankAnswer('not_needed', reason)
        continue
      }
      const answer = product.answers.get(name)!
      if (name === 'provider' && answer.value !== null) {
        if (fromSecond) answer.warnings.push('Only the second check found this product. The first check did not.')
        else if (product.secondMissing) answer.warnings.push('A second check did not list this as an existing product.')
      }
      answers[id] = answer
    }
  }

  const savings = shown.filter(isSavingsProduct)
  for (const product of savings) {
    const provider = answers[existingId(shown.indexOf(product) + 1, 'provider')]
    provider.warnings.push(`${product.name} looks like a savings or NS&I product, not an investment product. Check it should count as switched out.`)
  }
  answers[EXISTING_COUNT_ID] = resolved.length
    ? {
        ...blankAnswer('found', `Counted from the ${resolved.length} existing ${resolved.length === 1 ? 'product' : 'products'} listed below.`),
        value: String(resolved.length),
        warnings: savings.length ? [`Includes ${savings.map((p) => p.name).join(', ')}, which looks like a savings or NS&I product. Check the count.`] : [],
      }
    : blankAnswer('not_needed', 'No existing product was found.')

  const extra = resolved.slice(MAX_EXISTING)
  if (extra.length) {
    answers[existingId(MAX_EXISTING, 'type')].warnings.push(`The sheet has room for ${MAX_EXISTING} existing products. Not included: ${extra.map((p) => p.name).join(', ')}.`)
  }
  if (unseen.length) {
    const target = answers[existingId(1, 'type')]
    target.warnings.push(`A second check also found ${unseen.map((o) => `${o.name} (${o.provider.value ?? o.type.value})`).join(', ')}.`)
  }
  return shown.length
}
