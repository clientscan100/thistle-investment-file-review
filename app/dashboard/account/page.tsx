import { PageHeader } from '@/components/app/page-header'
import { ChangePasswordForm } from '@/components/settings/change-password-form'
import { PrivacyBanner } from '@/components/settings/privacy-banner'
import { ProfileForm } from '@/components/settings/profile-form'
import { SessionCard } from '@/components/settings/session-card'
import { SettingsTabs } from '@/components/settings/settings-tabs'
import { requireMember } from '@/lib/auth/session'

export const metadata = { title: 'My account' }

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { tab } = await searchParams
  const { supabase, user } = await requireMember()
  const { data: profile } = await supabase.from('profiles').select('full_name, email').eq('id', user.id).maybeSingle()

  const email = profile?.email ?? user.email ?? ''
  const providers = (user.app_metadata?.providers as string[] | undefined) ?? []

  return (
    <>
      <PageHeader title="My account" description="Your own profile and sign-in. Changes here only affect you." />
      <div className="flex max-w-3xl flex-col px-6 py-6 lg:px-10">
        <SettingsTabs
          label="Account sections"
          initialTab={typeof tab === 'string' ? tab : undefined}
          tabs={[
            {
              value: 'profile',
              label: 'Profile',
              content: <ProfileForm initialName={profile?.full_name ?? ''} email={email} />,
            },
            {
              value: 'security',
              label: 'Security',
              content: (
                <>
                  <PrivacyBanner />
                  <SessionCard email={email} />
                  <ChangePasswordForm hasPassword={providers.includes('email')} email={email} name={profile?.full_name} />
                </>
              ),
            },
          ]}
        />
      </div>
    </>
  )
}
