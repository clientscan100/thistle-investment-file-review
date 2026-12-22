import { cn } from '@/lib/utils'
import { BAND_LABEL, confidenceBand, formatConfidence } from '@/lib/documents/report'

const DOT: Record<ReturnType<typeof confidenceBand>, string> = {
  high: 'bg-success',
  good: 'bg-success/55',
  review: 'bg-warning',
}

/** A percentage with a coloured dot. Colour is never the only signal: the band name is read out too. */
export function ConfidenceBadge({ value, className }: { value: number; className?: string }) {
  const band = confidenceBand(value)
  return (
    <span
      className={cn(
        'inline-flex w-fit items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium tabular-nums',
        band === 'review'
          ? 'border-warning/40 bg-warning-muted text-warning-foreground'
          : 'border-border bg-card text-foreground',
        className,
      )}
    >
      <span aria-hidden="true" className={cn('size-2 rounded-full', DOT[band])} />
      {formatConfidence(value)}
      <span className="sr-only"> reading accuracy, {BAND_LABEL[band]}</span>
    </span>
  )
}
