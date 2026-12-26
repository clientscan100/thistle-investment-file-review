import { PageHeaderSkeleton, PageSkeleton } from '@/components/app/page-skeleton'
import { Skeleton } from '@/components/ui/skeleton'

export default function DocumentLoading() {
  return (
    <PageSkeleton label="Loading document">
      <PageHeaderSkeleton eyebrow titleWidth="w-64" actions={2} />
      <div className="flex flex-col gap-4 px-6 py-6 lg:px-10">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-6 w-16" />
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5 sm:p-6">
          <Skeleton className="h-5 w-48 max-w-full" />
          <div className="flex flex-col gap-2.5">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        </div>
      </div>
    </PageSkeleton>
  )
}
