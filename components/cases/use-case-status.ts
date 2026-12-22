'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import useSWR from 'swr'
import type { CaseStatus } from '@/lib/cases/status'

const POLL_MS = 3000

async function fetchStatus(url: string): Promise<CaseStatus> {
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) throw new Error(`Status check failed (${res.status})`)
  return res.json()
}

/**
 * Polls the case's small status endpoint while `active`, and re-renders the page only when
 * `key(status)` stops matching `current` (what the page was rendered with). Progress in between
 * comes from the returned status, so the page itself is not re-fetched on every tick.
 * Polling pauses while the tab is hidden.
 */
export function useCaseStatus(caseId: string, active: boolean, key: (status: CaseStatus) => string, current: string) {
  const router = useRouter()
  const { data } = useSWR(active ? `/api/cases/${caseId}/status` : null, fetchStatus, {
    refreshInterval: POLL_MS,
    revalidateOnFocus: false,
    dedupingInterval: POLL_MS - 500,
  })
  const changed = active && data !== undefined && key(data) !== current

  // `data` is a dependency so a refresh is retried on the next tick if the page has not caught up yet.
  useEffect(() => {
    if (changed) router.refresh()
  }, [changed, data, router])

  return active ? data : undefined
}
