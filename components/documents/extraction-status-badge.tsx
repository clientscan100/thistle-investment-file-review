import { CircleAlert, CircleCheck } from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'

export type ExtractionStatus = 'pending' | 'running' | 'done' | 'failed'

/** Plain status text with an icon, styled so it doesn't look like a button. */
export function ExtractionStatusBadge({ status }: { status: ExtractionStatus }) {
  if (status === 'done') {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm text-foreground">
        <CircleCheck className="size-4 text-success" aria-hidden="true" />
        Read
      </span>
    )
  }
  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium text-destructive">
        <CircleAlert className="size-4" aria-hidden="true" />
        Failed
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm text-muted-foreground">
      <Spinner className="size-3.5" />
      {status === 'running' ? 'Reading' : 'Queued'}
    </span>
  )
}
