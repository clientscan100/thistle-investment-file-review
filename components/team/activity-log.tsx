import { getFormatters } from '@/lib/auth/profile'

type Entry = {
  id: number
  eventType: string
  actor: string | null
  target: string | null
  metadata: Record<string, unknown>
  createdAt: string
}

const EVENT_LABELS: Record<string, (e: Entry) => string> = {
  'company.created': () => 'created the company',
  'company.updated': () => 'updated company details',
  'company.sso_updated': (e) => (e.metadata.enabled ? 'turned on Microsoft sign-in' : 'updated Microsoft sign-in settings'),
  'invitation.created': (e) => `invited ${String(e.metadata.email ?? 'someone')} as ${String(e.metadata.role ?? 'member')}`,
  'invitation.revoked': () => 'revoked an invite',
  'member.joined': () => 'joined the company',
  'member.added': () => 'joined via Microsoft sign-in',
  'member.role_changed': (e) => `changed ${e.target ?? 'a member'} to ${String(e.metadata.to ?? '')}`,
  'member.removed': (e) => `removed ${e.target ?? 'a member'}`,
}

function describe(e: Entry) {
  return EVENT_LABELS[e.eventType]?.(e) ?? e.eventType.replace(/[._]/g, ' ')
}

export async function ActivityLog({ entries }: { entries: Entry[] }) {
  if (!entries.length) return null
  const { formatDate, formatDateTime } = await getFormatters()

  const days = new Map<string, Entry[]>()
  for (const e of entries) {
    const day = formatDate(e.createdAt)
    days.set(day, [...(days.get(day) ?? []), e])
  }

  return (
    <section aria-labelledby="activity-heading" className="flex flex-col gap-3">
      <h2 id="activity-heading" className="font-serif text-lg font-semibold text-brand">
        Activity
      </h2>
      <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
        {Array.from(days.entries()).map(([day, list]) => (
          <div key={day} className="flex flex-col gap-1.5">
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{day}</h3>
            <ul className="flex flex-col gap-1">
              {list.map((e) => (
                <li key={e.id} className="flex items-baseline gap-3 text-sm">
                  <time dateTime={e.createdAt} className="w-12 shrink-0 font-mono text-xs text-muted-foreground">
                    {formatDateTime(e.createdAt).slice(-5)}
                  </time>
                  <span>
                    <span className="font-medium">{e.actor ?? 'System'}</span> {describe(e)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}
