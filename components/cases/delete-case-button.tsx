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
import { deleteCase } from '@/app/actions/cases'

/**
 * The "more" menu for a case. Delete sits inside it and still asks for the case reference.
 * On the case page the case is gone afterwards, so it goes back to the client; in a list it stays put.
 */
export function CaseMoreMenu({
  id,
  caseRef,
  inList = false,
}: {
  id: string
  caseRef: string
  inList?: boolean
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [open, setOpen] = useState(false)
  const [confirmation, setConfirmation] = useState('')

  return (
    <>
      <MoreActionsMenu
        label={inList ? `More actions for case ${caseRef}` : 'More case actions'}
        deleteLabel="Delete case"
        compact={inList}
        onDelete={() => setOpen(true)}
      />
      <AlertDialog
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen)
          if (!nextOpen) setConfirmation('')
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete case {caseRef}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the case, every uploaded document and all extracted content. This cannot be undone.
            </AlertDialogDescription>
            <label htmlFor="confirm-case-reference" className="flex flex-col gap-2 text-sm font-medium">
              Type <span className="font-mono">{caseRef}</span> to confirm
              <Input
                id="confirm-case-reference"
                autoComplete="off"
                autoCapitalize="off"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                aria-describedby="confirm-case-reference-hint"
              />
            </label>
            <p id="confirm-case-reference-hint" className="text-sm leading-relaxed text-muted-foreground">
              Enter the case reference exactly as shown.
            </p>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending || confirmation !== caseRef}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault()
                startTransition(async () => {
                  const result = await deleteCase(id, confirmation)
                  if (!result.ok) return void toast.error(result.error)
                  toast.success('Case deleted')
                  setOpen(false)
                  setConfirmation('')
                  if (inList) router.refresh()
                  else router.replace(`/dashboard/clients/${result.data!.clientId}`)
                })
              }}
            >
              Delete case
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
