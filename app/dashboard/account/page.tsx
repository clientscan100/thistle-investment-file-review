import { PageHeader } from '@/components/app/page-header'
import { ChangePasswordForm } from '@/components/settings/change-password-form'
import { DeleteAccountCard, type DeleteAccountScope } from '@/components/settings/delete-account-card'
import { DisplayForm } from '@/components/settings/display-form'
import { NotificationsForm } from '@/components/settings/notifications-form'
import { PrivacyBanner } from '@/components/settings/privacy-banner'
import { ProfileForm } from '@/components/settings/profile-form'
import { SessionCard } from '@/components/settings/session-card'
import { SettingsTabs } from '@/components/settings/settings-tabs'
import { SignInDetailsCard } from '@/components/settings/sign-in-details-card'
import { getDeletionImpact } from '@/lib/auth/account-deletion'
import { getOwnProfile } from '@/lib/auth/profile'
import { requireMember } from '@/lib/auth/session'
import { toDisplayPrefs } from '@/lib/display-prefs'
import { formatDateTime } from '@/lib/format'
import { createServiceClient } from '@/lib/supabase/server'

export const metadata = { title: 'My account' }

const PROVIDER_LABEL: Record<string, string> = { email: 'Email and password', azure: 'Microsoft' }

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { tab } = await searchParams
  const { user } = await requireMember()
  const profile = await getOwnProfile()
  const prefs = toDisplayPrefs(profile)

  const email = profile?.email ?? user.email ?? ''
  const providers = (user.app_metadata?.providers as string[] | undefined) ?? []
  const methods = Array.from(new Set((user.identities ?? []).map((i) => PROVIDER_LABEL[i.provider] ?? i.provider)))
  const impact = await getDeletionImpact(createServiceClient(), user.id)
  const deleteScope: DeleteAccountScope =
    impact.kind === 'no-company'
      ? { kind: 'no-company' }
      : impact.kind === 'blocked-owner'
        ? { kind: 'blocked-owner', companyName: impact.companyName, otherMembers: impact.otherMembers }
        : { kind: impact.kind, companyName: impact.companyName }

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
              content: (
                <ProfileForm
                  initial={{
                    fullName: profile?.full_name ?? '',
                    jobTitle: profile?.job_title ?? '',
                    phone: profile?.phone ?? '',
                    professionalRegistration: profile?.professional_registration ?? '',
                  }}
                  email={email}
                />
              ),
            },
            {
              value: 'preferences',
              label: 'Preferences',
              content: (
                <>
                  <DisplayForm initial={prefs} />
                  <NotificationsForm
                    initial={{
                      readFinished: profile?.notify_read_finished ?? false,
                      readFailed: profile?.notify_read_failed ?? true,
                    }}
                  />
                </>
              ),
            },
            {
              value: 'security',
              label: 'Security',
              content: (
                <>
                  <PrivacyBanner />
                  <SignInDetailsCard
                    methods={methods}
                    lastSignIn={formatDateTime(user.last_sign_in_at, prefs)}
                    created={formatDateTime(user.created_at, prefs)}
                  />
                  <SessionCard email={email} />
                  <ChangePasswordForm hasPassword={providers.includes('email')} email={email} name={profile?.full_name} />
                  <DeleteAccountCard email={email} scope={deleteScope} />
                </>
              ),
            },
          ]}
        />
      </div>
    </>
  )
}
