import { PageHeader } from '@/components/app/page-header'
import { FirmDetailsForm } from '@/components/settings/firm-details-form'
import { ProfileForm } from '@/components/settings/profile-form'
import { SsoSettingsForm } from '@/components/settings/sso-settings-form'
import { isManager, requireMember } from '@/lib/auth/session'

export const metadata = { title: 'Settings' }

export default async function SettingsPage() {
  const { supabase, user, membership } = await requireMember()

  const [{ data: company }, { data: profile }] = await Promise.all([
    supabase.from('companies').select('name, sso_enabled, sso_domain, sso_tenant_id').eq('id', membership.companyId).single(),
    supabase.from('profiles').select('full_name, email').eq('id', user.id).maybeSingle(),
  ])

  return (
    <>
      <PageHeader title="Settings" />
      <div className="flex max-w-3xl flex-col gap-6 px-6 py-6 lg:px-10">
        <ProfileForm initialName={profile?.full_name ?? ''} email={profile?.email ?? user.email ?? ''} />
        <FirmDetailsForm initialName={company?.name ?? ''} canEdit={isManager(membership.role)} />
        <SsoSettingsForm
          canEdit={membership.role === 'owner'}
          initial={{
            enabled: company?.sso_enabled ?? false,
            domain: company?.sso_domain ?? '',
            tenantId: company?.sso_tenant_id ?? '',
          }}
        />
      </div>
    </>
  )
}
