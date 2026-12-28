'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { Building2, CircleHelp, FolderOpen, Loader2, Menu, Settings2, UserRound, Users } from 'lucide-react'
import { AccountMenu } from '@/components/app/account-menu'
import { BrandMark } from '@/components/app/brand-mark'
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import type { RunningCase } from '@/lib/attention'
import { cn } from '@/lib/utils'

const SECTIONS = [
  {
    label: 'Work',
    items: [
      { href: '/dashboard', label: 'Clients', icon: Building2 },
      { href: '/dashboard/cases', label: 'Cases', icon: FolderOpen },
    ],
  },
  {
    label: 'Company',
    items: [
      { href: '/dashboard/team', label: 'Team', icon: Users },
      { href: '/dashboard/settings', label: 'Company settings', icon: Settings2 },
    ],
  },
  {
    label: 'Personal',
    items: [{ href: '/dashboard/account', label: 'My account', icon: UserRound }],
  },
  {
    label: 'Support',
    items: [{ href: '/dashboard/help', label: 'Help', icon: CircleHelp }],
  },
]

// Case pages live under /dashboard/clients/[id]/cases/..., but belong to Cases in the menu.
const CLIENT_CASE_PAGE = /^\/dashboard\/clients\/[^/]+\/cases(\/|$)/

function isActive(pathname: string, href: string) {
  const onCasePage = CLIENT_CASE_PAGE.test(pathname)
  if (href === '/dashboard') return pathname === '/dashboard' || (pathname.startsWith('/dashboard/clients') && !onCasePage)
  if (href === '/dashboard/cases' && onCasePage) return true
  return pathname === href || pathname.startsWith(`${href}/`)
}

type Identity = {
  firmName: string
  userName: string
  userEmail: string
  role: string
  /** Documents being read and assessments generating, across the company. */
  runningCount: number
  /** Which cases that work belongs to. */
  runningCases: RunningCase[]
  /** Documents or assessments that failed and need someone to retry them. */
  attentionCount: number
}

function runningLabel(c: RunningCase) {
  const parts: string[] = []
  if (c.sheet) parts.push('filling in the sheet')
  if (c.documents > 0) parts.push(c.documents === 1 ? 'reading 1 document' : `reading ${c.documents} documents`)
  return `${c.caseRef}: ${parts.join(', ')}`
}

function NavIndicator({
  running,
  attention,
  runningCases,
}: {
  running: number
  attention: number
  runningCases: RunningCase[]
}) {
  if (attention > 0) {
    return (
      <span className="ml-auto rounded-full bg-destructive px-2 py-0.5 text-xs font-semibold text-destructive-foreground">
        {attention}
        <span className="sr-only"> {attention === 1 ? 'case needs attention' : 'cases need attention'}</span>
      </span>
    )
  }
  if (running > 0) {
    return (
      <TooltipProvider delayDuration={200}>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="ml-auto flex items-center gap-1.5 text-xs text-sidebar-foreground/75">
              <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              {running}
              <span className="sr-only">
                {' '}
                {running === 1 ? 'item running' : 'items running'}
                {runningCases.length > 0 ? `: ${runningCases.map(runningLabel).join('; ')}` : ''}
              </span>
            </span>
          </TooltipTrigger>
          <TooltipContent side="right" className="max-w-72">
            <p className="font-medium">Running now</p>
            <ul className="mt-1 flex flex-col gap-0.5">
              {runningCases.map((c) => (
                <li key={c.caseId}>{runningLabel(c)}</li>
              ))}
            </ul>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    )
  }
  return null
}

function Brand({ firmName }: { firmName: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <BrandMark />
      <div className="flex min-w-0 flex-col">
        <span className="font-serif text-base font-semibold leading-tight">FileTrace</span>
        <span className="truncate text-xs text-sidebar-foreground/70">{firmName}</span>
      </div>
    </div>
  )
}

function MenuBody({ identity, onNavigate }: { identity: Identity; onNavigate?: () => void }) {
  const pathname = usePathname()

  return (
    <>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-5">
        {SECTIONS.map((section) => {
          const headingId = `nav-${section.label.toLowerCase()}`
          return (
            <div key={section.label} className="flex flex-col gap-1">
              <p id={headingId} className="px-3 pb-1 text-xs font-medium text-sidebar-foreground/60">
                {section.label}
              </p>
              <ul aria-labelledby={headingId} className="flex flex-col gap-1">
                {section.items.map((item) => {
                  const active = isActive(pathname, item.href)
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'flex min-h-[44px] items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-sidebar-indicator md:min-h-10',
                          active
                            ? 'bg-sidebar-elevated text-sidebar-accent-foreground'
                            : 'text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                        )}
                      >
                        <item.icon className={cn('size-4 shrink-0', active && 'text-sidebar-indicator')} aria-hidden="true" />
                        {item.label}
                        {item.href === '/dashboard/cases' ? (
                          <NavIndicator
                            running={identity.runningCount}
                            attention={identity.attentionCount}
                            runningCases={identity.runningCases}
                          />
                        ) : null}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </nav>
      <div className="border-t border-sidebar-border p-3">
        <AccountMenu
          userName={identity.userName}
          userEmail={identity.userEmail}
          role={identity.role}
          onNavigate={onNavigate}
        />
      </div>
    </>
  )
}

export function AppSidebar(identity: Identity) {
  const [open, setOpen] = useState(false)

  return (
    <>
      <aside className="hidden h-dvh w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:flex">
        <div className="border-b border-sidebar-border px-5 py-4">
          <Brand firmName={identity.firmName} />
        </div>
        <MenuBody identity={identity} />
      </aside>

      <div className="sticky top-0 z-40 flex items-center justify-between gap-4 bg-sidebar px-4 py-2 text-sidebar-foreground md:hidden">
        <Brand firmName={identity.firmName} />
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger className="flex size-[44px] shrink-0 items-center justify-center rounded-md hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-sidebar-indicator">
            <Menu className="size-5" aria-hidden="true" />
            <span className="sr-only">Open menu</span>
          </SheetTrigger>
          <SheetContent side="left" className="gap-0 border-sidebar-border bg-sidebar text-sidebar-foreground">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <SheetDescription className="sr-only">Move between areas of FileTrace</SheetDescription>
            <div className="border-b border-sidebar-border py-4 pl-5 pr-12">
              <Brand firmName={identity.firmName} />
            </div>
            <MenuBody identity={identity} onNavigate={() => setOpen(false)} />
          </SheetContent>
        </Sheet>
      </div>
    </>
  )
}
