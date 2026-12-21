'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

export type SettingsTab = { value: string; label: string; content: React.ReactNode }

export function SettingsTabs({ label, tabs }: { label: string; tabs: SettingsTab[] }) {
  const router = useRouter()
  const pathname = usePathname()
  const requested = useSearchParams().get('tab')
  const current = tabs.find((t) => t.value === requested)?.value ?? tabs[0].value

  return (
    <Tabs value={current} onValueChange={(value) => router.replace(`${pathname}?tab=${value}`, { scroll: false })} className="gap-6">
      <TabsList variant="line" aria-label={label} className="w-full justify-start gap-6 rounded-none border-b border-border p-0 group-data-[orientation=horizontal]/tabs:h-auto">
        {tabs.map((tab) => (
          <TabsTrigger
            key={tab.value}
            value={tab.value}
            className="h-auto flex-none rounded-none px-1 pb-3 pt-1 text-base text-muted-foreground after:bottom-0 after:bg-primary data-[state=active]:text-brand"
          >
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {tabs.map((tab) => (
        <TabsContent key={tab.value} value={tab.value} className="flex flex-col gap-6">
          {tab.content}
        </TabsContent>
      ))}
    </Tabs>
  )
}
