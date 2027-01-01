import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { HomePage } from '@/components/home/home-page'
import { getRequestUser } from '@/lib/auth/session'

export const metadata: Metadata = {
  title: { absolute: 'FileTrace | Investment file review, from client file to clear results' },
  description:
    'FileTrace reads the documents in a client’s investment case, fills in the assessment and traces every answer to its page, so you only check what needs a person.',
  alternates: { canonical: '/' },
  robots: { index: true, follow: true },
}

export default async function Home() {
  const { user } = await getRequestUser()
  if (user) redirect('/dashboard')

  return <HomePage />
}
