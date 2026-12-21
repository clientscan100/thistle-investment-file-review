import { Badge } from '@/components/ui/badge'
import { Spinner } from '@/components/ui/spinner'

export type ExtractionStatus = 'pending' | 'running' | 'done' | 'failed'

export function ExtractionStatusBadge({ status }: { status: ExtractionStatus }) {
  if (status === 'done') return <Badge className="bg-success text-success-foreground">Read</Badge>
  if (status === 'failed') return <Badge variant="destructive">Failed</Badge>
  return (
    <Badge variant="secondary" className="gap-1.5">
      <Spinner className="size-3" />
      {status === 'running' ? 'Reading' : 'Queued'}
    </Badge>
  )
}
