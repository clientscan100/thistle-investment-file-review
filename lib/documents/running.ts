import type { ExtractionStatus } from '@/components/documents/extraction-status-badge'

/** A read is cut off at 300 seconds, so one still marked running after this long has stopped without saving. */
export const STALE_READ_MS = 6 * 60 * 1000

export const STOPPED_READ_MESSAGE = 'Reading stopped before it finished. Use Retry to read this document again.'
export const NOT_STARTED_READ_MESSAGE = 'Reading never started, for example because the page was closed during the upload. Use Retry to read this document.'

export function isStaleRead(status: string, startedAt: string | null | undefined, now = Date.now()) {
  return status === 'running' && Boolean(startedAt) && now - Date.parse(startedAt as string) > STALE_READ_MS
}

/** Uploads start reading straight away, so a document still waiting after this long never started. */
export function isUnstartedRead(status: string, createdAt: string | null | undefined, now = Date.now()) {
  return status === 'pending' && Boolean(createdAt) && now - Date.parse(createdAt as string) > STALE_READ_MS
}

/** True when a read is marked as in progress but has stopped, or never began. */
export function isStoppedRead(
  status: string,
  startedAt: string | null | undefined,
  createdAt: string | null | undefined,
  now = Date.now(),
) {
  return isStaleRead(status, startedAt, now) || isUnstartedRead(status, createdAt, now)
}

/** The status to show: a read that has stopped without saving shows as failed so it can be retried. */
export function shownStatus(
  status: string,
  startedAt: string | null | undefined,
  error: string | null = null,
  createdAt: string | null | undefined = null,
) {
  if (isStaleRead(status, startedAt)) return { status: 'failed' as ExtractionStatus, error: STOPPED_READ_MESSAGE }
  if (isUnstartedRead(status, createdAt)) return { status: 'failed' as ExtractionStatus, error: NOT_STARTED_READ_MESSAGE }
  return { status: status as ExtractionStatus, error }
}
