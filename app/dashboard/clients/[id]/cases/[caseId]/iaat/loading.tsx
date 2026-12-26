import { PageHeaderSkeleton, PageSkeleton } from '@/components/app/page-skeleton'
import { Skeleton } from '@/components/ui/skeleton'

export default function IaatLoading() {
  return (
    <PageSkeleton label="Loading Investment Advice Assessment">
      <PageHeaderSkeleton eyebrow titleWidth="w-72" actions={2} />
      <div className="flex flex-col gap-4 px-6 py-6 lg:px-10">
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-8 w-24" />
        </div>
        <div className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-1.5">
                <Skeleton className="h-4 w-44 max-w-full" />
                <Skeleton className="h-3.5 w-64 max-w-full" />
              </div>
              <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </PageSkeleton>
  )
}
