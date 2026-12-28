import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/app/page-header'
import { FirmDetailsForm } from '@/components/settings/firm-details-form'
import { SettingsTabs } from '@/components/settings/settings-tabs'
import { SsoSettingsForm } from '@/components/settings/sso-settings-form'
import { isManager, requireMember } from '@/lib/auth/session'

export const metadata = { title: 'Company settings' }

export default async function FirmSettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { tab } = await searchParams
  // Personal settings used to live here; keep old links working.
  if (tab === 'profile' || tab === 'security') redirect(`/dashboard/account?tab=${tab}`)

  const { supabase, membership } = await requireMember()
  const { data: company } = await supabase
    .from('companies')
    .select('name, frn, address, phone, website, sso_enabled, sso_domain, sso_tenant_id')
    .eq('id', membership.companyId)
    .single()

  return (
    <>
      <PageHeader title="Company settings" description="Shared by everyone in your company." />
      <div className="flex max-w-3xl flex-col px-6 py-6 lg:px-10">
        <SettingsTabs
          label="Company settings sections"
          initialTab={typeof tab === 'string' ? tab : undefined}
          tabs={[
            {
              value: 'company',
              label: 'Company',
              content: (
                <FirmDetailsForm
                  canEdit={isManager(membership.role)}
                  initial={{
                    name: company?.name ?? '',
                    frn: company?.frn ?? '',
                    address: company?.address ?? '',
                    phone: company?.phone ?? '',
                    website: company?.website ?? '',
                  }}
                />
              ),
            },
            {
              value: 'sign-in',
              label: 'Microsoft sign-in',
              content: (
                <SsoSettingsForm
                  canEdit={membership.role === 'owner'}
                  initial={{
                    enabled: company?.sso_enabled ?? false,
                    domain: company?.sso_domain ?? '',
                    tenantId: company?.sso_tenant_id ?? '',
                  }}
                />
              ),
            },
          ]}
        />
      </div>
    </>
  )
}
