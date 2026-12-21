'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

const TABS = [
  { value: 'profile', label: 'Profile' },
  { value: 'company', label: 'Company' },
  { value: 'security', label: 'Security' },
] as const

type TabValue = (typeof TABS)[number]['value']

export function SettingsTabs({
  profile,
  company,
  security,
}: {
  profile: React.ReactNode
  company: React.ReactNode
  security: React.ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const requested = searchParams.get('tab')
  const current: TabValue = TABS.some((t) => t.value === requested) ? (requested as TabValue) : 'profile'

  return (
    <Tabs value={current} onValueChange={(value) => router.replace(`${pathname}?tab=${value}`, { scroll: false })} className="gap-6">
      <TabsList variant="line" aria-label="Settings sections" className="w-full justify-start gap-6 rounded-none border-b border-border p-0 group-data-[orientation=horizontal]/tabs:h-auto">
        {TABS.map((tab) => (
          <TabsTrigger
            key={tab.value}
            value={tab.value}
            className="h-auto flex-none rounded-none px-1 pb-3 pt-1 text-base text-muted-foreground after:bottom-0 after:bg-primary data-[state=active]:text-brand"
          >
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="profile" className="flex flex-col gap-6">
        {profile}
      </TabsContent>
      <TabsContent value="company" className="flex flex-col gap-6">
        {company}
      </TabsContent>
      <TabsContent value="security" className="flex flex-col gap-6">
        {security}
      </TabsContent>
    </Tabs>
  )
}
