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

/** The "more" menu on the case page. Delete sits inside it and still asks for the case reference. */
export function CaseMoreMenu({ id, caseRef }: { id: string; caseRef: string }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [open, setOpen] = useState(false)
  const [confirmation, setConfirmation] = useState('')

  return (
    <>
      <MoreActionsMenu label="More case actions" deleteLabel="Delete case" onDelete={() => setOpen(true)} />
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
                  router.replace(`/dashboard/clients/${result.data!.clientId}`)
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
