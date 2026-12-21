'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { LogOut, Settings, Users, UsersRound } from 'lucide-react'
import { BrandMark } from '@/components/app/brand-mark'
import { signOut } from '@/app/actions/firm'
import { cn } from '@/lib/utils'

const NAV = [
  { href: '/dashboard', label: 'Clients', icon: UsersRound, exact: false, match: ['/dashboard', '/dashboard/clients'] },
  { href: '/dashboard/team', label: 'Team', icon: Users, exact: true, match: ['/dashboard/team'] },
  { href: '/dashboard/settings', label: 'Settings', icon: Settings, exact: true, match: ['/dashboard/settings'] },
]

function isActive(pathname: string, match: string[]) {
  if (match.includes('/dashboard') && (pathname === '/dashboard' || pathname.startsWith('/dashboard/clients'))) return true
  return match.some((m) => m !== '/dashboard' && pathname.startsWith(m))
}

export function AppSidebar({
  firmName,
  userName,
  userEmail,
  role,
}: {
  firmName: string
  userName: string
  userEmail: string
  role: string
}) {
  const pathname = usePathname()
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  return (
    <aside className="flex shrink-0 flex-col bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:h-dvh md:w-64">
      <div className="flex items-center gap-3 border-b border-sidebar-border px-5 py-4">
        <BrandMark />
        <div className="flex min-w-0 flex-col">
          <span className="font-serif text-base font-semibold leading-tight">FileTrace</span>
          <span className="truncate text-xs text-sidebar-foreground/60">{firmName}</span>
        </div>
      </div>

      <nav aria-label="Main" className="flex gap-1 overflow-x-auto px-3 py-3 md:flex-1 md:flex-col">
        {NAV.map((item) => {
          const active = isActive(pathname, item.match)
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'relative flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                active
                  ? 'bg-sidebar-elevated text-sidebar-accent-foreground'
                  : 'text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
              )}
            >
              {active ? (
                <span aria-hidden="true" className="absolute inset-y-1.5 left-0 hidden w-0.5 rounded-full bg-sidebar-indicator md:block" />
              ) : null}
              <item.icon className="size-4" aria-hidden="true" />
              {item.label}
            </Link>
          )
        })}
      </nav>

      <div className="hidden items-center gap-3 border-t border-sidebar-border px-5 py-4 md:flex">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium">{userName}</span>
          <span className="truncate text-xs capitalize text-sidebar-foreground/60">
            {role} · {userEmail}
          </span>
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await signOut()
              router.replace('/signin')
            })
          }
          className="rounded-md p-2 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-sidebar-ring"
        >
          <LogOut className="size-4" aria-hidden="true" />
          <span className="sr-only">Sign out</span>
        </button>
      </div>
    </aside>
  )
}
