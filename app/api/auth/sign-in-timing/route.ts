import { NextResponse } from 'next/server'

const PHASES = new Set(['signed_in', 'failed', 'sign_in_slow', 'redirect_slow'])
const MAX_MS = 10 * 60 * 1000

function cleanMs(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_MS
    ? Math.round(value)
    : null
}

// Records how long password sign-in steps take, so slow sign-ins show up in the server logs.
// Only a phase name and durations are accepted; no email or other user data is logged.
export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return new NextResponse(null, { status: 400 })
  }
  if (!body || typeof body !== 'object') return new NextResponse(null, { status: 400 })
  const { phase, signInMs, sinceSubmitMs } = body as Record<string, unknown>
  if (typeof phase !== 'string' || !PHASES.has(phase)) return new NextResponse(null, { status: 400 })

  console.info(
    `[signin-timing] phase=${phase} signInMs=${cleanMs(signInMs) ?? '-'} sinceSubmitMs=${cleanMs(sinceSubmitMs) ?? '-'}`,
  )
  return new NextResponse(null, { status: 204 })
}
