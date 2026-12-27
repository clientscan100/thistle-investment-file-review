'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import type { ActionResult } from '@/app/actions/firm'
import { getMembership, getRequestUser } from '@/lib/auth/session'
import { fieldForKey, MAX_EXISTING, MAX_PRODUCTS, PRODUCT_FIELDS, productKey } from '@/lib/iaat/fields'
import { loadExtraction, loadReviews } from '@/lib/iaat/load'
import { buildSummary, SUMMARY_KEY } from '@/lib/iaat/summary-sheet'
import { buildSheet, existingReviewKey, productReviewKey, type Decision } from '@/lib/iaat/types'
import { normaliseValue } from '@/lib/iaat/values'

const uuid = z.string().uuid()
const AnswerKey = z.string().min(1).max(200)
const RawValue = z.string().max(5000, 'That answer is too long.')
const INVALID: Record<string, string> = {
  date: 'Enter a real date.',
  money: 'Enter an amount in pounds, such as 1250.50.',
  percent: 'Enter a percentage between 0 and 100, such as 0.75.',
  list: 'Choose an answer from the list.',
  name: 'Enter at least two letters.',
}
const SAVE_FAILED = 'Could not save your decision. Please try again.'

async function open(caseId: string) {
  if (!uuid.safeParse(caseId).success) return { error: 'Case not found.' }
  const { supabase, user } = await getRequestUser()
  const membership = await getMembership()
  if (!user || !membership) return { error: 'Please sign in again.' }
  const [{ data: kase }, extraction, reviews] = await Promise.all([
    supabase.from('cases').select('client_id').eq('id', caseId).maybeSingle(),
    loadExtraction(supabase, caseId),
    loadReviews(supabase, caseId),
  ])
  if (!kase) return { error: 'Case not found.' }
  if (extraction?.status === 'running') return { error: 'Wait until the sheet has been filled in.' }
  if (!extraction?.result) return { error: 'The sheet has not been filled in yet.' }

  const save = async (key: string, decision: Decision, value: string | null, foundValue: string | null): Promise<ActionResult> => {
    const { error } = await supabase.from('case_extraction_reviews').upsert({
      case_id: caseId,
      company_id: membership.companyId,
      answer_key: key,
      decision,
      value,
      found_value: foundValue,
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
    })
    if (error) {
      console.error('[iaat] review not saved', error.message)
      return { ok: false, error: SAVE_FAILED }
    }
    refresh()
    return { ok: true }
  }
  const saveMany = async (rows: { key: string; value: string | null }[]): Promise<ActionResult> => {
    const reviewedAt = new Date().toISOString()
    const { error } = await supabase.from('case_extraction_reviews').upsert(
      rows.map((r) => ({
        case_id: caseId,
        company_id: membership.companyId,
        answer_key: r.key,
        decision: 'accepted' as Decision,
        value: r.value,
        found_value: r.value,
        reviewed_by: user.id,
        reviewed_at: reviewedAt,
      })),
    )
    if (error) {
      console.error('[iaat] reviews not saved', error.message)
      return { ok: false, error: SAVE_FAILED }
    }
    refresh()
    return { ok: true }
  }
  const remove = async (keys: string[]): Promise<ActionResult> => {
    const { error } = await supabase.from('case_extraction_reviews').delete().eq('case_id', caseId).in('answer_key', keys)
    if (error) return { ok: false, error: SAVE_FAILED }
    refresh()
    return { ok: true }
  }
  const refresh = () => revalidatePath(`/dashboard/clients/${kase.client_id}/cases/${caseId}/iaat`)
  return { result: extraction.result, reviews, save, saveMany, remove }
}

/**
 * Accepts every answer in the list that was found cleanly: found or worked out, no warnings, no other answer, and not yet decided.
 * Conflicts, gaps and anything with a warning are skipped, so a person still looks at those.
 */
export async function acceptFoundAnswers(caseId: string, keys: string[]): Promise<ActionResult & { accepted?: number }> {
  const parsed = z.array(AnswerKey).min(1).max(500).safeParse(keys)
  if (!parsed.success) return { ok: false, error: 'Nothing to accept.' }
  const c = await open(caseId)
  if (c.error !== undefined) return { ok: false, error: c.error }

  const wanted = new Set(parsed.data)
  const { caseItems, products } = buildSheet(c.result, c.reviews)
  const rows = [...caseItems, ...products.flatMap((p) => p.items)]
    .filter((i) => wanted.has(i.key) && !i.review && i.answer?.value != null)
    .filter((i) => (i.answer?.status === 'found' || i.answer?.status === 'worked_out') && i.answer.warnings.length === 0 && i.answer.candidates.length <= 1)
    .map((i) => ({ key: i.key, value: i.answer?.value ?? null }))
  if (rows.length === 0) return { ok: false, error: 'No answers here can be accepted in one go.' }

  const saved = await c.saveMany(rows)
  return saved.ok ? { ok: true, accepted: rows.length } : saved
}

/** Saves the auditor's answer. An empty value means they decided the cell should stay blank. */
export async function decideAnswer(caseId: string, key: string, rawValue: string | null): Promise<ActionResult> {
  if (!AnswerKey.safeParse(key).success) return { ok: false, error: 'Question not found.' }
  const c = await open(caseId)
  if (c.error !== undefined) return { ok: false, error: c.error }

  const { caseItems, products } = buildSheet(c.result, c.reviews)
  const item = [...caseItems, ...products.flatMap((p) => p.items)].find((i) => i.key === key)
  const field = fieldForKey(key)
  if (!item || !field) return { ok: false, error: 'Question not found.' }

  let value: string | null = null
  if (rawValue !== null && rawValue.trim()) {
    const parsed = RawValue.safeParse(rawValue)
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message }
    value = normaliseValue(field, parsed.data)
    if (value === null) return { ok: false, error: INVALID[field.kind] ?? 'Check this answer.' }
  }
  const found = item.answer?.value ?? null
  return c.save(key, value === found ? 'accepted' : 'changed', value, found)
}

/** Accepts the summary as written (rawText is null), or saves the auditor's own wording. Empty wording leaves the tab blank. */
export async function decideSummary(caseId: string, rawText: string | null): Promise<ActionResult> {
  const c = await open(caseId)
  if (c.error !== undefined) return { ok: false, error: c.error }
  const { found } = buildSummary(c.result, c.reviews)
  if (found === null) return { ok: false, error: 'There is no summary to decide on.' }
  // An accepted summary is read back from the result, so only the auditor's own wording is stored.
  if (rawText === null) return c.save(SUMMARY_KEY, 'accepted', null, found)
  const parsed = RawValue.safeParse(rawText.trim())
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message }
  return c.save(SUMMARY_KEY, parsed.data === found ? 'accepted' : 'changed', parsed.data === found ? null : parsed.data, found)
}

export async function undoSummaryDecision(caseId: string): Promise<ActionResult> {
  const c = await open(caseId)
  return c.error !== undefined ? { ok: false, error: c.error } : c.remove([SUMMARY_KEY])
}

export async function undoDecision(caseId: string, key: string): Promise<ActionResult> {
  if (!AnswerKey.safeParse(key).success || !fieldForKey(key)) return { ok: false, error: 'Question not found.' }
  const c = await open(caseId)
  return c.error !== undefined ? { ok: false, error: c.error } : c.remove([key])
}

export async function addProduct(caseId: string, name: string): Promise<ActionResult> {
  const parsed = z.string().trim().min(2, 'Enter the product name.').max(200, 'That name is too long.').safeParse(name)
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message }
  const c = await open(caseId)
  if (c.error !== undefined) return { ok: false, error: c.error }
  if (buildSheet(c.result, c.reviews).products.length >= MAX_PRODUCTS) {
    return { ok: false, error: `The sheet has room for ${MAX_PRODUCTS} products.` }
  }
  return c.save(productReviewKey(`added-${randomUUID().slice(0, 8)}`), 'added', parsed.data, null)
}

/** Takes a product out of the sheet. One the auditor added is deleted; one that was found can be put back. */
export async function removeProduct(caseId: string, productId: string): Promise<ActionResult> {
  const c = await open(caseId)
  if (c.error !== undefined) return { ok: false, error: c.error }
  if (!buildSheet(c.result, c.reviews).products.some((p) => p.id === productId)) return { ok: false, error: 'Product not found.' }
  const key = productReviewKey(productId)
  if (c.reviews.some((r) => r.key === key && r.decision === 'added')) {
    return c.remove([key, ...PRODUCT_FIELDS.map((f) => productKey(f.id, productId))])
  }
  return c.save(key, 'removed', null, null)
}

/** Takes one existing product (a slot in the sheet's existing-products table) out of the sheet. It can be put back. */
export async function removeExistingProduct(caseId: string, slot: number): Promise<ActionResult> {
  if (!Number.isInteger(slot) || slot < 1 || slot > MAX_EXISTING) return { ok: false, error: 'Product not found.' }
  const c = await open(caseId)
  if (c.error !== undefined) return { ok: false, error: c.error }
  return c.save(existingReviewKey(slot), 'removed', null, null)
}

export async function restoreExistingProduct(caseId: string, slot: number): Promise<ActionResult> {
  if (!Number.isInteger(slot) || slot < 1 || slot > MAX_EXISTING) return { ok: false, error: 'Product not found.' }
  const c = await open(caseId)
  return c.error !== undefined ? { ok: false, error: c.error } : c.remove([existingReviewKey(slot)])
}

export async function restoreProduct(caseId: string, productId: string): Promise<ActionResult> {
  const c = await open(caseId)
  if (c.error !== undefined) return { ok: false, error: c.error }
  if (!c.result.products.some((p) => p.id === productId)) return { ok: false, error: 'Product not found.' }
  if (buildSheet(c.result, c.reviews).products.length >= MAX_PRODUCTS) return { ok: false, error: `The sheet has room for ${MAX_PRODUCTS} products.` }
  return c.remove([productReviewKey(productId)])
}
