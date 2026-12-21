import Link from 'next/link'
import { AuthShell } from '@/components/auth/auth-shell'
import { Button } from '@/components/ui/button'

export const metadata = { title: 'Sign-in link problem' }

export default async function AuthErrorPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  const expired = error === 'otp_expired' || error === 'flow_state_expired'
  return (
    <AuthShell
      title={expired ? 'That link has expired' : "We couldn't sign you in"}
      description={
        expired
          ? 'Links can only be used once and expire after a while. Please sign in again.'
          : 'The sign-in link was invalid or has already been used. Please try again.'
      }
    >
      <Button asChild>
        <Link href="/signin">Back to sign in</Link>
      </Button>
    </AuthShell>
  )
}
