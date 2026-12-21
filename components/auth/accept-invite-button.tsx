'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { acceptInvitation } from '@/app/actions/firm'

export function AcceptInviteButton({ token, signedInAs }: { token: string; signedInAs: string }) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  return (
    <div className="flex flex-col gap-4">
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <p className="text-sm text-muted-foreground">Signed in as {signedInAs}</p>
      <Button
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await acceptInvitation(token)
            if (!result.ok) return setError(result.error)
            router.replace('/dashboard')
            router.refresh()
          })
        }
      >
        {pending ? <Spinner /> : null}
        Accept invitation
      </Button>
    </div>
  )
}
