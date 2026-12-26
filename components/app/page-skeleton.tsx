import { Skeleton } from '@/components/ui/skeleton'

export function PageSkeleton({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-1 flex-col">
      <span className="sr-only">{label}</span>
      {children}
    </div>
  )
}

export function PageHeaderSkeleton({
  eyebrow = false,
  description = true,
  actions = 0,
  titleWidth = 'w-44',
}: {
  eyebrow?: boolean
  description?: boolean
  actions?: number
  titleWidth?: string
}) {
  return (
    <div className="flex flex-col gap-4 border-b border-border bg-card px-6 py-6 md:flex-row md:items-end md:justify-between lg:px-10">
      <div className="flex min-w-0 flex-col gap-2">
        {eyebrow ? <Skeleton className="h-4 w-48 max-w-full" /> : null}
        <Skeleton className={`h-8 max-w-full ${titleWidth}`} />
        {description ? <Skeleton className="h-4 w-72 max-w-full" /> : null}
      </div>
      {actions > 0 ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {Array.from({ length: actions }, (_, i) => (
            <Skeleton key={i} className={i === 0 ? 'h-9 w-28' : 'h-9 w-24'} />
          ))}
        </div>
      ) : null}
    </div>
  )
}

export function TableCardSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="hidden items-center justify-between gap-4 border-b border-border bg-muted/40 px-4 py-3 sm:flex">
        <Skeleton className="h-3.5 w-28" />
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-3.5 w-20" />
        <Skeleton className="h-3.5 w-16" />
      </div>
      <div className="divide-y divide-border">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex flex-col gap-2 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Skeleton className={i % 2 === 0 ? 'h-4 w-48 max-w-full' : 'h-4 w-36 max-w-full'} />
              <Skeleton className="h-3.5 w-32 max-w-full" />
            </div>
            <div className="flex items-center gap-4">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="hidden h-4 w-20 sm:block" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function SettingsTabsSkeleton() {
  return (
    <div className="flex max-w-3xl flex-col gap-6 px-6 py-6 lg:px-10">
      <div className="flex items-center gap-2 border-b border-border pb-3">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-8 w-32" />
      </div>
      <div className="flex flex-col gap-5 rounded-lg border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-col gap-1.5">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-4 w-64 max-w-full" />
        </div>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-9 w-full" />
          </div>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-9 w-full" />
          </div>
        </div>
        <div>
          <Skeleton className="h-9 w-28" />
        </div>
      </div>
    </div>
  )
}
