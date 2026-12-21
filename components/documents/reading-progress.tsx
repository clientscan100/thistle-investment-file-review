import { progressLabel, progressPercent, type ExtractionProgress } from '@/lib/documents/progress'
import { cn } from '@/lib/utils'

export function ReadingProgress({
  progress,
  documentName,
  className,
}: {
  progress: ExtractionProgress | null
  documentName: string
  className?: string
}) {
  const percent = progressPercent(progress)
  const label = progressLabel(progress)

  return (
    <span className={cn('flex flex-col gap-1.5', className)}>
      <span className="flex items-center justify-between gap-4 text-xs text-muted-foreground">
        <span>{label}</span>
        {percent !== null ? <span className="font-medium tabular-nums text-foreground">{percent}%</span> : null}
      </span>
      <span
        role="progressbar"
        aria-label={`Reading ${documentName}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? undefined}
        aria-valuetext={percent === null ? label : `${label}, ${percent}%`}
        className="block h-1.5 overflow-hidden rounded-full bg-brand/15"
      >
        {percent === null ? (
          <span className="block h-full w-1/3 rounded-full bg-primary animate-progress-waiting" />
        ) : (
          <span
            className="block h-full rounded-full bg-primary transition-[width] duration-700 ease-out motion-reduce:transition-none"
            style={{ width: `${percent}%` }}
          />
        )}
      </span>
    </span>
  )
}
