export type ExtractionProgress = {
  stage: 'reading' | 'checking'
  unit: 'page' | 'image'
  done: number
  total: number
}

export type OnProgress = (progress: ExtractionProgress) => void

const READING_ENDS_AT = 85
const CHECKING_ENDS_AT = 98

/** Null until the first part has been read, because there is nothing real to measure before then. */
export function progressPercent(progress: ExtractionProgress | null): number | null {
  if (!progress || progress.total <= 0) return null
  const share = Math.min(1, Math.max(0, progress.done / progress.total))
  if (progress.stage === 'checking') return Math.round(READING_ENDS_AT + share * (CHECKING_ENDS_AT - READING_ENDS_AT))
  return share === 0 ? null : Math.round(share * READING_ENDS_AT)
}

export function progressLabel(progress: ExtractionProgress | null): string {
  if (!progress || progress.total <= 0) return 'Reading the file'
  const { stage, unit, done, total } = progress
  const units = `${unit}${total === 1 ? '' : 's'}`
  if (stage === 'checking') return `Double-checking ${total} ${units}`
  if (done === 0) return `Reading ${total} ${units}`
  if (done >= total) return 'Checking the results'
  return `${done} of ${total} ${units} read`
}
