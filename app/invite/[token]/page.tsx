import Link from 'next/link'
import { z } from 'zod'
import { AuthShell } from '@/components/auth/auth-shell'
import { AcceptInviteButton } from '@/components/auth/accept-invite-button'
import { Button } from '@/components/ui/button'
import { getRequestUser } from '@/lib/auth/session'
import { createServiceClient } from '@/lib/supabase/server'

export const metadata = { title: 'Join your company' }

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const valid = z.string().uuid().safeParse(token).success

  const service = createServiceClient()
  const { data: invite } = valid
    ? await service
        .from('company_invitations')
        .select('email, role, status, expires_at, companies(name)')
        .eq('token', token)
        .maybeSingle()
    : { data: null }

  const usable = invite && invite.status === 'pending' && new Date(invite.expires_at) > new Date()
  if (!usable) {
    return (
      <AuthShell title="Invitation not available" description="This invitation has expired, was withdrawn or has already been used. Ask your administrator to send a new one.">
        <Button asChild variant="outline">
          <Link href="/signin">Go to sign in</Link>
        </Button>
      </AuthShell>
    )
  }

  const firmName = (invite.companies as unknown as { name: string } | null)?.name ?? 'your company'
  const { user } = await getRequestUser()
  const next = `/invite/${token}`

  return (
    <AuthShell
      title={`Join ${firmName}`}
      description={`You've been invited as ${invite.role === 'admin' ? 'an admin' : 'a member'}. The invitation is for ${invite.email}.`}
    >
      {user ? (
        <AcceptInviteButton token={token} signedInAs={user.email ?? ''} />
      ) : (
        <div className="flex flex-col gap-3">
          <Button asChild>
            <Link href={`/signin?next=${encodeURIComponent(next)}`}>Sign in to accept</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={`/signup?next=${encodeURIComponent(next)}`}>Create an account</Link>
          </Button>
        </div>
      )}
    </AuthShell>
  )
}
