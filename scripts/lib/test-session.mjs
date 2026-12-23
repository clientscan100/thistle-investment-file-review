// Shared set-up for the Pritchard acceptance scripts.
//
// These scripts talk to the REAL Supabase project behind the dev server (service role) and
// sign in as the case owner with a one-off magic link. Run them only against the dev server
// started from this checkout (BASE_URL, default http://localhost:3000), never against production.
import { createClient } from '@supabase/supabase-js'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

export const fixtureDir = path.join(root, 'tests', 'fixtures', 'pritchard')
export const tmpDir = process.env.IAAT_TEST_TMP ?? os.tmpdir()
export const base = process.env.BASE_URL ?? 'http://localhost:3000'
// The made-up Pritchard case (three PDFs uploaded) and its owner. Override for another environment.
export const caseId = process.env.IAAT_TEST_CASE_ID ?? '90adf8cb-4f03-4f85-bfaa-b50e28b94700'
const userId = process.env.IAAT_TEST_USER_ID ?? 'db6c01a0-19a4-4e70-8a3b-521afd72a4e1'

export function fail(message, code = 2) {
  console.error(message)
  process.exit(code)
}

export function connect() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !service || !anonKey) fail('Missing NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY or SUPABASE_SERVICE_ROLE_KEY. Put them in .env.development.local.')
  return { url, anonKey, admin: createClient(url, service) }
}

/** Signs in as the case owner and returns the session cookie the app expects. */
export async function signIn({ url, anonKey, admin }) {
  const { data: u, error: userError } = await admin.auth.admin.getUserById(userId)
  if (userError || !u?.user) fail(`Could not find the test user ${userId}: ${userError?.message ?? 'not found'}`)
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: 'magiclink', email: u.user.email })
  if (linkError) fail(`Could not create a sign-in link: ${linkError.message}`)
  const anon = createClient(url, anonKey)
  const { data: sess, error } = await anon.auth.verifyOtp({ type: 'magiclink', token_hash: link.properties.hashed_token })
  if (error) fail(`Could not sign in: ${error.message}`)
  const ref = new URL(url).hostname.split('.')[0]
  return `sb-${ref}-auth-token=base64-${Buffer.from(JSON.stringify(sess.session)).toString('base64url')}`
}

const stem = (name) => name.replace(/\.pdf$/i, '').trim().toLowerCase()

/** The case must hold exactly the PDFs kept in the fixtures folder, or the results mean nothing. */
export function checkCaseMatchesFixtures(docs) {
  const wanted = fs
    .readdirSync(fixtureDir)
    .filter((f) => f.startsWith('Pritchard - ') && f.endsWith('.pdf') && !f.includes('Test scenario'))
    .map(stem)
  const have = docs.map((d) => stem(d.name))
  const missing = wanted.filter((w) => !have.includes(w))
  const extra = have.filter((h) => !wanted.includes(h))
  if (missing.length || extra.length) {
    fail(
      `Case ${caseId} does not hold the Pritchard fixture documents.\n` +
        (missing.length ? `  Missing: ${missing.join(', ')}\n` : '') +
        (extra.length ? `  Not in tests/fixtures/pritchard: ${extra.join(', ')}\n` : '') +
        'Upload the PDFs from tests/fixtures/pritchard/ to a case and set IAAT_TEST_CASE_ID.',
    )
  }
}
