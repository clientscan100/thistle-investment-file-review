'use client'

import Link from 'next/link'
import { useTransition } from 'react'
import { ChevronsUpDown, LogOut, ShieldCheck, UserRound } from 'lucide-react'
import { signOut } from '@/app/actions/firm'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export function AccountMenu({
  userName,
  userEmail,
  role,
  onNavigate,
}: {
  userName: string
  userEmail: string
  role: string
  onNavigate?: () => void
}) {
  const [pending, startTransition] = useTransition()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={pending}
        className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left transition-colors hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-sidebar-indicator data-[state=open]:bg-sidebar-accent"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium">{userName}</span>
          <span className="text-xs capitalize text-sidebar-foreground/70">{pending ? 'Signing out…' : role}</span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-sidebar-foreground/70" aria-hidden="true" />
        <span className="sr-only">Account menu</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="w-(--radix-dropdown-menu-trigger-width) min-w-56">
        <DropdownMenuLabel className="break-all text-xs font-normal text-muted-foreground">{userEmail}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/dashboard/account" onClick={onNavigate}>
            <UserRound aria-hidden="true" />
            My profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/dashboard/account?tab=security" onClick={onNavigate}>
            <ShieldCheck aria-hidden="true" />
            Security
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() =>
            startTransition(async () => {
              await signOut()
              // Full page load so no cached signed-in pages or in-memory auth state survive into the next sign-in.
              window.location.assign('/signin')
            })
          }
        >
          <LogOut aria-hidden="true" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
