'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { revokeInvitation } from '@/app/actions/firm'
import { DateText } from '@/components/app/date-text'

type Invite = { id: string; email: string; role: string; expires_at: string }

export function PendingInvites({ invites }: { invites: Invite[] }) {
  if (!invites.length) return null
  return (
    <section aria-labelledby="invites-heading" className="flex flex-col gap-3">
      <h2 id="invites-heading" className="font-serif text-lg font-semibold text-brand">
        Pending invites
      </h2>
      <ul className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
        {invites.map((i) => (
          <InviteRow key={i.id} invite={i} />
        ))}
      </ul>
    </section>
  )
}

function InviteRow({ invite }: { invite: Invite }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  return (
    <li className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
      <div className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{invite.email}</span>
        <span className="text-xs capitalize text-muted-foreground">
          {invite.role} · expires <DateText value={invite.expires_at} />
        </span>
      </div>
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await revokeInvitation(invite.id)
            if (!result.ok) return void toast.error(result.error)
            toast.success('Invite revoked')
            router.refresh()
          })
        }
      >
        Revoke
      </Button>
    </li>
  )
}
