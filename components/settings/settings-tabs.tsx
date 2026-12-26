'use client'

import { useState } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

export type SettingsTab = { value: string; label: string; content: React.ReactNode }

type SettingsTabsProps = { label: string; tabs: SettingsTab[]; initialTab?: string }

export function SettingsTabs({ label, tabs, initialTab }: SettingsTabsProps) {
  const [current, setCurrent] = useState(() => tabs.find((t) => t.value === initialTab)?.value ?? tabs[0].value)

  // Every tab is already rendered by the server, so switching only needs local state;
  // the URL is kept in sync so links and refreshes land on the same tab.
  function selectTab(value: string) {
    setCurrent(value)
    const url = new URL(window.location.href)
    url.searchParams.set('tab', value)
    window.history.replaceState(null, '', url)
  }

  return (
    <Tabs value={current} onValueChange={selectTab} className="gap-6">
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
