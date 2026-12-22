'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { createFirm, signOut } from '@/app/actions/firm'

export function CreateFirmForm() {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const name = String(new FormData(e.currentTarget).get('name') ?? '')
    startTransition(async () => {
      const result = await createFirm({ name })
      if (!result.ok) return setError(result.error)
      router.replace('/dashboard')
      router.refresh()
    })
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor="name">Company name</Label>
        <Input id="name" name="name" required maxLength={200} autoComplete="organization" />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? <Spinner /> : null}
        Create company
      </Button>
      <Button
        type="button"
        variant="ghost"
        onClick={() =>
          startTransition(async () => {
            await signOut()
            router.replace('/signin')
          })
        }
      >
        Sign out
      </Button>
    </form>
  )
}
