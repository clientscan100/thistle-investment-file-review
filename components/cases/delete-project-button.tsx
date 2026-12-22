'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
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
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { deleteProject } from '@/app/actions/projects'

export function DeleteProjectButton({ id, projectRef, caseCount }: { id: string; projectRef: string; caseCount: number }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [confirmation, setConfirmation] = useState('')
  const [pending, startTransition] = useTransition()

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen)
        if (!nextOpen) setConfirmation('')
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Delete project ${projectRef}`}>
          <Trash2 aria-hidden="true" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete project {projectRef}?</AlertDialogTitle>
          <AlertDialogDescription>
            {caseCount
              ? 'Its cases and their documents are kept and move to “Cases not in a project”.'
              : 'This project has no cases, so nothing else is affected.'}
          </AlertDialogDescription>
          <label htmlFor="confirm-project-reference" className="flex flex-col gap-2 text-sm font-medium">
            Type <span className="font-mono">{projectRef}</span> to confirm
            <Input
              id="confirm-project-reference"
              autoComplete="off"
              autoCapitalize="off"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              aria-describedby="confirm-project-reference-hint"
            />
          </label>
          <p id="confirm-project-reference-hint" className="text-sm leading-relaxed text-muted-foreground">
            Enter the project reference exactly as shown.
          </p>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending || confirmation !== projectRef}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={(e) => {
              e.preventDefault()
              startTransition(async () => {
                const result = await deleteProject(id, confirmation)
                if (!result.ok) return void toast.error(result.error)
                setOpen(false)
                toast.success('Project deleted')
                router.refresh()
              })
            }}
          >
            Delete project
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
