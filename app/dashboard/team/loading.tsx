import { PageHeaderSkeleton, PageSkeleton, TableCardSkeleton } from '@/components/app/page-skeleton'

export default function TeamLoading() {
  return (
    <PageSkeleton label="Loading team">
      <PageHeaderSkeleton titleWidth="w-28" actions={1} />
      <div className="flex flex-col gap-8 px-6 py-6 lg:px-10">
        <TableCardSkeleton rows={5} />
        <TableCardSkeleton rows={3} />
      </div>
    </PageSkeleton>
  )
}
