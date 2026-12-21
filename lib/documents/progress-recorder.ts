import 'server-only'

import type { ExtractionProgress, OnProgress } from '@/lib/documents/progress'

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
    /** Drops anything unsaved and waits for the write in flight, so it cannot land after the final result. */
    async stop() {
      latest = null
      await writing
    },
  }
}
