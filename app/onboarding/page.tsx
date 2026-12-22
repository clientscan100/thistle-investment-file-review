import { redirect } from 'next/navigation'
import { AuthShell } from '@/components/auth/auth-shell'
import { CreateFirmForm } from '@/components/auth/create-firm-form'
import { getMembership, getRequestUser } from '@/lib/auth/session'

export const metadata = { title: 'Set up your company' }

export default async function OnboardingPage() {
  const { user } = await getRequestUser()
  if (!user) redirect('/signin')
  if (await getMembership()) redirect('/dashboard')

  return (
    <AuthShell
      title="Set up your company"
      description="You'll be the owner. You can invite colleagues and switch on Microsoft sign-in afterwards. If a colleague has invited you, open the link in their invitation instead."
    >
      <CreateFirmForm />
    </AuthShell>
  )
}
