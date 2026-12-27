'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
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
import { Input } from '@/components/ui/input'
import { MoreActionsMenu } from '@/components/common/more-actions-menu'
import { deleteClientRecord } from '@/app/actions/clients'

/** The "more" menu on the client page. Delete sits inside it and still asks for the client name. */
export function ClientMoreMenu({ id, name }: { id: string; name: string }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [open, setOpen] = useState(false)
  const [confirmation, setConfirmation] = useState('')

  return (
    <>
      <MoreActionsMenu label="More client actions" deleteLabel="Delete client" onDelete={() => setOpen(true)} />
      <AlertDialog
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen)
          if (!nextOpen) setConfirmation('')
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the client record, its projects and cases, every uploaded document and all extracted content. This cannot be undone.
            </AlertDialogDescription>
            <label htmlFor="confirm-client-name" className="flex flex-col gap-2 text-sm font-medium">
              Type <span className="font-mono">{name}</span> to confirm
              <Input
                id="confirm-client-name"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                aria-describedby="confirm-client-name-hint"
              />
            </label>
            <p id="confirm-client-name-hint" className="text-sm leading-relaxed text-muted-foreground">
              Enter the client name exactly as shown.
            </p>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending || confirmation !== name}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault()
                startTransition(async () => {
                  const result = await deleteClientRecord(id, confirmation)
                  if (!result.ok) return void toast.error(result.error)
                  toast.success('Client deleted')
                  router.replace('/dashboard')
                })
              }}
            >
              Delete client
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
