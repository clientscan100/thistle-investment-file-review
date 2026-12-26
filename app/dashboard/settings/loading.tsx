import { PageHeaderSkeleton, PageSkeleton, SettingsTabsSkeleton } from '@/components/app/page-skeleton'

export default function SettingsLoading() {
  return (
    <PageSkeleton label="Loading company settings">
      <PageHeaderSkeleton titleWidth="w-48" />
      <SettingsTabsSkeleton />
    </PageSkeleton>
  )
}
