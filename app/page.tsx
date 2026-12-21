import { redirect } from 'next/navigation'
import { getRequestUser } from '@/lib/auth/session'

export default async function Home() {
  const { user } = await getRequestUser()
  redirect(user ? '/dashboard' : '/signin')
}
