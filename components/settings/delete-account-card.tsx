'use client'

import { useRouter } from 'next/navigation'
import { useId, useState, useTransition } from 'react'
import { Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { SettingsCard } from '@/components/settings/settings-card'
import { deleteAccount } from '@/app/actions/account'

export type DeleteAccountScope =
  | { kind: 'no-company' }
  | { kind: 'leave-company'; companyName: string }
  | { kind: 'delete-company'; companyName: string }
  | { kind: 'blocked-owner'; companyName: string; otherMembers: number }

function consequences(scope: DeleteAccountScope): string {
  switch (scope.kind) {
    case 'no-company':
      return 'This permanently deletes your sign-in and profile.'
    case 'leave-company':
      return `This permanently deletes your sign-in and profile and removes you from ${scope.companyName}. The company's clients, cases and documents stay with the company.`
    case 'delete-company':
      return `You are the only person in ${scope.companyName}, so deleting your account also permanently deletes the company: every client, project, case, uploaded document and extracted result.`
    case 'blocked-owner':
      return ''
  }
}

export function DeleteAccountCard({ email, scope }: { email: string; scope: DeleteAccountScope }) {
  const router = useRouter()
  const inputId = useId()
  const [open, setOpen] = useState(false)
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const blocked = scope.kind === 'blocked-owner'
  const matches = confirmation.trim().toLowerCase() === email.toLowerCase()

  return (
    <>
      <SettingsCard
        title="Delete account"
        description={
          blocked
            ? `You are the owner of ${scope.companyName}, which has ${scope.otherMembers === 1 ? '1 other person' : `${scope.otherMembers} other people`} in it. Remove them on the Team page before you delete your account, so the company is not left without an owner.`
            : consequences(scope)
        }
        footer={
          <Button type="button" variant="destructive" disabled={blocked} onClick={() => setOpen(true)}>
            <Trash2 aria-hidden="true" />
            Delete my account
          </Button>
        }
      >
        <p className="text-sm leading-relaxed text-muted-foreground">This cannot be undone. You will be signed out straight away.</p>
      </SettingsCard>

      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (pending) return
          setOpen(next)
          if (!next) {
            setConfirmation('')
            setError(null)
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete your account?</AlertDialogTitle>
            <AlertDialogDescription>{consequences(scope)} This cannot be undone.</AlertDialogDescription>
            <label htmlFor={inputId} className="flex flex-col gap-2 text-sm font-medium">
              Type <span className="font-mono break-all">{email}</span> to confirm
              <Input
                id={inputId}
                type="email"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
              />
            </label>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending || !matches}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault()
                setError(null)
                startTransition(async () => {
                  const result = await deleteAccount({ email: confirmation })
                  if (!result.ok) return setError(result.error)
                  toast.success('Your account has been deleted.')
                  router.replace('/')
                  router.refresh()
                })
              }}
            >
              {pending ? <Spinner /> : null}
              Delete account
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
