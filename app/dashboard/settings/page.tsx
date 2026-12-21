import { Suspense } from 'react'
import { PageHeader } from '@/components/app/page-header'
import { ChangePasswordForm } from '@/components/settings/change-password-form'
import { FirmDetailsForm } from '@/components/settings/firm-details-form'
import { PrivacyBanner } from '@/components/settings/privacy-banner'
import { ProfileForm } from '@/components/settings/profile-form'
import { SessionCard } from '@/components/settings/session-card'
import { SettingsTabs } from '@/components/settings/settings-tabs'
import { SsoSettingsForm } from '@/components/settings/sso-settings-form'
import { isManager, requireMember } from '@/lib/auth/session'

export const metadata = { title: 'Settings' }

export default async function SettingsPage() {
  const { supabase, user, membership } = await requireMember()

  const [{ data: company }, { data: profile }] = await Promise.all([
    supabase.from('companies').select('name, sso_enabled, sso_domain, sso_tenant_id').eq('id', membership.companyId).single(),
    supabase.from('profiles').select('full_name, email').eq('id', user.id).maybeSingle(),
  ])

  const email = profile?.email ?? user.email ?? ''
  const providers = (user.app_metadata?.providers as string[] | undefined) ?? []
  const hasPassword = providers.includes('email')

  return (
    <>
      <PageHeader title="Settings" description="Manage your account, firm and data controls." />
      <div className="flex max-w-3xl flex-col px-6 py-6 lg:px-10">
        <Suspense>
          <SettingsTabs
            profile={<ProfileForm initialName={profile?.full_name ?? ''} email={email} />}
            company={
              <>
                <FirmDetailsForm initialName={company?.name ?? ''} canEdit={isManager(membership.role)} />
                <SsoSettingsForm
                  canEdit={membership.role === 'owner'}
                  initial={{
                    enabled: company?.sso_enabled ?? false,
                    domain: company?.sso_domain ?? '',
                    tenantId: company?.sso_tenant_id ?? '',
                  }}
                />
              </>
            }
            security={
              <>
                <PrivacyBanner />
                <SessionCard email={email} />
                <ChangePasswordForm hasPassword={hasPassword} />
              </>
            }
          />
        </Suspense>
      </div>
    </>
  )
}
