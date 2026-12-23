import type { ExtractionStatus } from '@/components/documents/extraction-status-badge'

/** A read is cut off at 300 seconds, so one still marked running after this long has stopped without saving. */
export const STALE_READ_MS = 6 * 60 * 1000

export const STOPPED_READ_MESSAGE = 'Reading stopped before it finished. Use Retry to read this document again.'

export function isStaleRead(status: string, startedAt: string | null | undefined, now = Date.now()) {
  return status === 'running' && Boolean(startedAt) && now - Date.parse(startedAt as string) > STALE_READ_MS
}

/** The status to show: a read that has stopped without saving shows as failed so it can be retried. */
export function shownStatus(status: string, startedAt: string | null | undefined, error: string | null = null) {
  if (isStaleRead(status, startedAt)) return { status: 'failed' as ExtractionStatus, error: STOPPED_READ_MESSAGE }
  return { status: status as ExtractionStatus, error }
}
