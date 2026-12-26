import { PageHeaderSkeleton, PageSkeleton, TableCardSkeleton } from '@/components/app/page-skeleton'
import { Skeleton } from '@/components/ui/skeleton'

export default function ClientsLoading() {
  return (
    <PageSkeleton label="Loading clients">
      <PageHeaderSkeleton titleWidth="w-32" actions={1} />
      <div className="flex flex-col gap-4 px-6 py-6 lg:px-10">
        <Skeleton className="h-9 w-full max-w-sm" />
        <TableCardSkeleton rows={6} />
      </div>
    </PageSkeleton>
  )
}
