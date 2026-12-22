import { STATUS_LABEL, type AnswerStatus } from '@/lib/iaat/types'
import { cn } from '@/lib/utils'

const TONE: Record<AnswerStatus, string> = {
  found: 'border-success/40 bg-success-muted text-foreground',
  worked_out: 'border-brand/20 bg-brand-muted text-brand',
  conflict: 'border-warning/40 bg-warning-muted text-warning-foreground',
  unreadable: 'border-warning/40 bg-warning-muted text-warning-foreground',
  not_found: 'border-border bg-card text-foreground',
  not_needed: 'border-border bg-card text-muted-foreground',
}

export function StatusBadge({ status }: { status: AnswerStatus }) {
  return <span className={cn('inline-flex rounded-md border px-2 py-0.5 text-xs font-medium', TONE[status])}>{STATUS_LABEL[status]}</span>
}
