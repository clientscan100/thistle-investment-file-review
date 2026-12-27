import { AppSidebar } from '@/components/app/app-sidebar'
import { DisplayPrefsProvider } from '@/components/app/display-prefs-provider'
import { getOwnProfile } from '@/lib/auth/profile'
import { requireMember } from '@/lib/auth/session'
import { toDisplayPrefs } from '@/lib/display-prefs'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { supabase, user, membership } = await requireMember()
  const [{ data: company }, profile] = await Promise.all([
    supabase.from('companies').select('name').eq('id', membership.companyId).single(),
    getOwnProfile(),
  ])

  return (
    <DisplayPrefsProvider prefs={toDisplayPrefs(profile)}>
      <div className="flex min-h-dvh flex-col bg-background md:flex-row">
        <AppSidebar
          firmName={company?.name ?? 'Your company'}
          userName={profile?.full_name || user.email || 'You'}
          userEmail={user.email ?? ''}
          role={membership.role}
        />
        <main id="main-content" className="flex min-w-0 flex-1 flex-col">
          {children}
        </main>
      </div>
    </DisplayPrefsProvider>
  )
}
