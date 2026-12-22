'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { Building2, FolderOpen, Menu, Settings2, UserRound, Users } from 'lucide-react'
import { AccountMenu } from '@/components/app/account-menu'
import { BrandMark } from '@/components/app/brand-mark'
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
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
]

function isActive(pathname: string, href: string) {
  if (href === '/dashboard') return pathname === '/dashboard' || pathname.startsWith('/dashboard/clients')
  return pathname === href || pathname.startsWith(`${href}/`)
}

type Identity = {
  firmName: string
  userName: string
  userEmail: string
  role: string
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
