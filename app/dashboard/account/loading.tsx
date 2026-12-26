import { PageHeaderSkeleton, PageSkeleton, SettingsTabsSkeleton } from '@/components/app/page-skeleton'

export default function AccountLoading() {
  return (
    <PageSkeleton label="Loading account settings">
      <PageHeaderSkeleton titleWidth="w-36" />
      <SettingsTabsSkeleton />
    </PageSkeleton>
  )
}
