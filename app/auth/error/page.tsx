import Link from 'next/link'
import { AuthShell } from '@/components/auth/auth-shell'
import { Button } from '@/components/ui/button'

export const metadata = { title: 'Sign-in link problem' }

export default async function AuthErrorPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  const expired = error === 'otp_expired' || error === 'flow_state_expired'
  // Supabase has already verified the email by the time it redirects with a code. This error only means
  // the link was opened in a different browser or app from the one used to sign up, so there is no
  // session to start here.
  const otherBrowser = error === 'pkce_code_verifier_not_found'

  const { title, description, action } = otherBrowser
    ? {
        title: 'Your email address is confirmed',
        description:
          'You opened the link in a different browser from the one you signed up in, so we could not sign you in automatically. Sign in with the email and password you chose.',
        action: 'Go to sign in',
      }
    : expired
      ? {
          title: 'That link has expired',
          description: 'Links can only be used once and expire after a while. Please sign in again.',
          action: 'Back to sign in',
        }
      : {
          title: "We couldn't sign you in",
          description: 'The sign-in link was invalid or has already been used. Please try again.',
          action: 'Back to sign in',
        }

  return (
    <AuthShell title={title} description={description}>
      <Button asChild>
        <Link href="/signin">{action}</Link>
      </Button>
    </AuthShell>
  )
}
