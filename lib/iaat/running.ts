/** A run older than this has died (the fill route stops well before it), so it no longer counts as running. */
export const STALE_RUNNING_MS = 6 * 60 * 1000

export function isSheetRunning(status: string | null | undefined, startedAt: string | null | undefined) {
  return status === 'running' && Boolean(startedAt) && Date.now() - Date.parse(startedAt as string) < STALE_RUNNING_MS
}
