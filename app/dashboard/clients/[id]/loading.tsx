import { PageHeaderSkeleton, PageSkeleton, TableCardSkeleton } from '@/components/app/page-skeleton'
import { Skeleton } from '@/components/ui/skeleton'

export default function ClientLoading() {
  return (
    <PageSkeleton label="Loading client">
      <PageHeaderSkeleton eyebrow description={false} titleWidth="w-56" actions={2} />
      <div className="flex flex-col gap-8 px-6 py-6 lg:px-10">
        <div className="flex flex-col gap-5 rounded-lg border border-border bg-card p-5 sm:p-6">
          <Skeleton className="h-6 w-32" />
          <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="flex flex-col gap-1.5">
                <Skeleton className="h-3 w-28" />
                <Skeleton className="h-4 w-40 max-w-full" />
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-6 w-40" />
              <Skeleton className="h-4 w-72 max-w-full" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="h-9 w-28" />
              <Skeleton className="h-9 w-24" />
            </div>
          </div>
          <TableCardSkeleton rows={4} />
        </div>
      </div>
    </PageSkeleton>
  )
}
