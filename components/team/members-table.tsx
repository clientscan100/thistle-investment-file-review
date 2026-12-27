'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { changeMemberRole, removeMember } from '@/app/actions/firm'
import { DateText } from '@/components/app/date-text'

type Role = 'owner' | 'admin' | 'member'

export type MemberRow = {
  userId: string
  name: string | null
  email: string | null
  jobTitle: string | null
  phone: string | null
  registration: string | null
  role: Role
  joinedAt: string
}

const ROLE_LABEL: Record<Role, string> = { owner: 'Owner', admin: 'Admin', member: 'Member' }

export function MembersTable({ members, currentUserId, currentRole }: { members: MemberRow[]; currentUserId: string; currentRole: Role }) {
  return (
    <section aria-labelledby="members-heading" className="flex flex-col gap-3">
      <h2 id="members-heading" className="font-serif text-lg font-semibold text-brand">
        Members
      </h2>
      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-medium">Name</th>
              <th scope="col" className="px-4 py-2.5 font-medium">Role</th>
              <th scope="col" className="hidden px-4 py-2.5 font-medium md:table-cell">Joined</th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {members.map((m) => (
              <MemberRowView key={m.userId} member={m} isSelf={m.userId === currentUserId} currentRole={currentRole} />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function MemberRowView({ member, isSelf, currentRole }: { member: MemberRow; isSelf: boolean; currentRole: Role }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const canChangeRole = currentRole === 'owner' && !isSelf && member.role !== 'owner'
  const canRemove =
    !isSelf && member.role !== 'owner' && (currentRole === 'owner' || (currentRole === 'admin' && member.role === 'member'))

  return (
    <tr>
      <td className="px-4 py-3">
        <div className="flex flex-col">
          <span className="font-medium">
            {member.name || member.email || 'Unnamed'}
            {isSelf ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">(you)</span> : null}
          </span>
          {member.name && member.email ? <span className="text-xs text-muted-foreground">{member.email}</span> : null}
          {[member.jobTitle, member.phone, member.registration ? `Reg. ${member.registration}` : null].filter(Boolean).length ? (
            <span className="text-xs text-muted-foreground">
              {[member.jobTitle, member.phone, member.registration ? `Reg. ${member.registration}` : null]
                .filter(Boolean)
                .join(' · ')}
            </span>
          ) : null}
        </div>
      </td>
      <td className="px-4 py-3">
        {canChangeRole ? (
          <Select
            value={member.role}
            disabled={pending}
            onValueChange={(role) =>
              startTransition(async () => {
                const result = await changeMemberRole({ userId: member.userId, role: role as 'admin' | 'member' })
                if (!result.ok) return void toast.error(result.error)
                toast.success('Role updated')
                router.refresh()
              })
            }
          >
            <SelectTrigger size="sm" className="w-32" aria-label={`Role for ${member.name || member.email}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="admin">Admin</SelectItem>
              <SelectItem value="member">Member</SelectItem>
            </SelectContent>
          </Select>
        ) : (
          <Badge variant={member.role === 'owner' ? 'default' : 'secondary'}>{ROLE_LABEL[member.role]}</Badge>
        )}
      </td>
      <td className="hidden px-4 py-3 text-muted-foreground md:table-cell"><DateText value={member.joinedAt} /></td>
      <td className="px-4 py-3 text-right">
        {canRemove ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" disabled={pending}>
                Remove
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remove {member.name || member.email}?</AlertDialogTitle>
                <AlertDialogDescription>
                  They will lose access to the company&apos;s clients and documents straight away. Their account is not deleted, and you can invite them again later.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={() =>
                    startTransition(async () => {
                      const result = await removeMember(member.userId)
                      if (!result.ok) return void toast.error(result.error)
                      toast.success('Member removed')
                      router.refresh()
                    })
                  }
                >
                  Remove
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : null}
      </td>
    </tr>
  )
}
