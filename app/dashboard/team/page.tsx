import { PageHeader } from '@/components/app/page-header'
import { InviteMemberDialog } from '@/components/team/invite-member-dialog'
import { MembersTable, type MemberRow } from '@/components/team/members-table'
import { PendingInvites } from '@/components/team/pending-invites'
import { ActivityLog } from '@/components/team/activity-log'
import { isManager, requireMember, type MemberRole } from '@/lib/auth/session'

export const metadata = { title: 'Team' }

export default async function TeamPage() {
  const { supabase, user, membership } = await requireMember()
  const manager = isManager(membership.role)

  const [{ data: memberships }, { data: invites }, { data: audit }] = await Promise.all([
    supabase
      .from('company_memberships')
      .select('user_id, role, status, created_at')
      .eq('company_id', membership.companyId)
      .eq('status', 'active')
      .order('created_at'),
    manager
      ? supabase
          .from('company_invitations')
          .select('id, email, role, expires_at, created_at')
          .eq('company_id', membership.companyId)
          .eq('status', 'pending')
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [] as { id: string; email: string; role: string; expires_at: string; created_at: string }[] }),
    manager
      ? supabase
          .from('company_audit_log')
          .select('id, actor_user_id, target_user_id, event_type, metadata, created_at')
          .eq('company_id', membership.companyId)
          .order('created_at', { ascending: false })
          .limit(50)
      : Promise.resolve({ data: [] as { id: number; actor_user_id: string | null; target_user_id: string | null; event_type: string; metadata: Record<string, unknown>; created_at: string }[] }),
  ])

  const ids = Array.from(
    new Set([
      ...(memberships ?? []).map((m) => m.user_id),
      ...(audit ?? []).flatMap((a) => [a.actor_user_id, a.target_user_id]).filter((v): v is string => !!v),
    ]),
  )
  const { data: profiles } = ids.length
    ? await supabase
        .from('profiles')
        .select('id, email, full_name, job_title, phone, professional_registration')
        .in('id', ids)
    : {
        data: [] as {
          id: string
          email: string | null
          full_name: string | null
          job_title: string | null
          phone: string | null
          professional_registration: string | null
        }[],
      }
  const byId = new Map((profiles ?? []).map((p) => [p.id, p]))

  const members: MemberRow[] = (memberships ?? []).map((m) => ({
    userId: m.user_id,
    name: byId.get(m.user_id)?.full_name ?? null,
    email: byId.get(m.user_id)?.email ?? null,
    jobTitle: byId.get(m.user_id)?.job_title ?? null,
    phone: byId.get(m.user_id)?.phone ?? null,
    registration: byId.get(m.user_id)?.professional_registration ?? null,
    role: m.role as MemberRole,
    joinedAt: m.created_at,
  }))

  const nameOf = (id: string | null) => {
    if (!id) return null
    const p = byId.get(id)
    return p?.full_name || p?.email || 'Former member'
  }

  return (
    <>
      <PageHeader
        title="Team"
        description={`${members.length} ${members.length === 1 ? 'member' : 'members'}`}
        actions={manager ? <InviteMemberDialog canInviteAdmin={membership.role === 'owner'} /> : null}
      />
      <div className="flex flex-col gap-8 px-6 py-6 lg:px-10">
        <MembersTable members={members} currentUserId={user.id} currentRole={membership.role} />
        {manager ? <PendingInvites invites={invites ?? []} /> : null}
        {manager ? (
          <ActivityLog
            entries={(audit ?? []).map((a) => ({
              id: a.id,
              eventType: a.event_type,
              actor: nameOf(a.actor_user_id),
              target: nameOf(a.target_user_id),
              metadata: (a.metadata ?? {}) as Record<string, unknown>,
              createdAt: a.created_at,
            }))}
          />
        ) : null}
      </div>
    </>
  )
}
