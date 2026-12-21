'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

const REFRESH_MS = 3000

/** Re-fetches the server-rendered page every few seconds while `active` is true. */
export function useRefreshWhile(active: boolean) {
  const router = useRouter()
  useEffect(() => {
    if (!active) return
    const t = setInterval(() => router.refresh(), REFRESH_MS)
    return () => clearInterval(t)
  }, [active, router])
}
