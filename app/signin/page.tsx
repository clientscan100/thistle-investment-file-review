import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/session'
import { AuthShell } from '@/components/auth/auth-shell'
import { SignInForm } from '@/components/auth/sign-in-form'
import { safeNextPath } from '@/lib/auth/safe-next'
import { ssoErrorMessage } from '@/lib/auth/sso-errors'

export const metadata: Metadata = { title: 'Sign in' }

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; sso_error?: string }>
}) {
  const params = await searchParams
  const next = safeNextPath(params.next ?? null, '/dashboard')
  const { user } = await getRequestUser()
  if (user && !params.sso_error) redirect(next)
  return (
    <AuthShell
      title="Sign in"
      description="Use your work Microsoft account, or your email and password."
      footer={
        <>
          New company?{' '}
          <Link href="/signup" className="font-medium text-primary underline-offset-4 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <SignInForm next={next} initialError={ssoErrorMessage(params.sso_error)} />
    </AuthShell>
  )
}
