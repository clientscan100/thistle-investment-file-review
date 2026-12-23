import 'server-only'

import type { ExtractionProgress, OnProgress } from '@/lib/documents/progress'

const STOP_WAIT_MS = 5_000

/**
 * Saves progress one write at a time, skipping to the newest value, so writes from parallel page reads
 * cannot land out of order. A failed save is logged and never interrupts the read.
 */
export function createProgressRecorder(save: (progress: ExtractionProgress) => PromiseLike<{ error: { message: string } | null }>) {
  let latest: ExtractionProgress | null = null
  let writing: Promise<void> | null = null

  async function drain() {
    while (latest) {
      const next = latest
      latest = null
      try {
        const { error } = await save(next)
        if (error) console.warn('[extract] progress not saved', error.message)
      } catch (error) {
        console.warn('[extract] progress not saved', error instanceof Error ? error.message : error)
      }
    }
    writing = null
  }

  const record: OnProgress = (progress) => {
    latest = progress
    writing ??= drain()
  }

  return {
    record,
    /**
     * Drops anything unsaved and waits for the write in flight, so it cannot land after the final result.
     * The wait is capped: a hung progress write must never stop the result itself from being saved,
     * and a late progress write cannot overwrite it because it only applies while the status is running.
     */
    async stop() {
      latest = null
      if (!writing) return
      let timer: ReturnType<typeof setTimeout> | undefined
      await Promise.race([writing, new Promise<void>((resolve) => (timer = setTimeout(resolve, STOP_WAIT_MS)))])
      clearTimeout(timer)
    },
  }
}
