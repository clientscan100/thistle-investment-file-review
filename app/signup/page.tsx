import type { Metadata } from 'next'
import Link from 'next/link'
import { AuthShell } from '@/components/auth/auth-shell'
import { SignUpForm } from '@/components/auth/sign-up-form'
import { safeNextPath } from '@/lib/auth/safe-next'

export const metadata: Metadata = { title: 'Create account' }

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const params = await searchParams
  const next = safeNextPath(params.next ?? null, '/onboarding')
  return (
    <AuthShell
      title="Create your account"
      description="If your company uses Microsoft sign-in, use that on the sign-in page instead."
      footer={
        <>
          Already have an account?{' '}
          <Link href="/signin" className="font-medium text-primary underline-offset-4 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <SignUpForm next={next} />
    </AuthShell>
  )
}
