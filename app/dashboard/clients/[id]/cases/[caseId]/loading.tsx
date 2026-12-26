import { PageHeaderSkeleton, PageSkeleton, TableCardSkeleton } from '@/components/app/page-skeleton'
import { Skeleton } from '@/components/ui/skeleton'

export default function CaseLoading() {
  return (
    <PageSkeleton label="Loading case">
      <PageHeaderSkeleton eyebrow description={false} titleWidth="w-48" actions={2} />
      <div className="flex flex-col gap-6 px-6 py-6 lg:px-10">
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-5 w-60 max-w-full" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
          <Skeleton className="h-9 w-36 shrink-0" />
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
          <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-card px-6 py-10">
            <Skeleton className="h-8 w-8 rounded-full" />
            <Skeleton className="h-4 w-56 max-w-full" />
            <Skeleton className="h-3.5 w-40 max-w-full" />
          </div>
          <TableCardSkeleton rows={4} />
        </div>
      </div>
    </PageSkeleton>
  )
}
