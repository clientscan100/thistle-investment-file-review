import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { HomePage } from '@/components/home/home-page'
import { getRequestUser } from '@/lib/auth/session'

export const metadata: Metadata = {
  description:
    'See how FileTrace reads investment advice files, scores how reliable each section is and lists what needs checking.',
  alternates: { canonical: '/' },
  robots: { index: true, follow: true },
}

export default async function Home() {
  const { user } = await getRequestUser()
  if (user) redirect('/dashboard')

  return <HomePage />
}
