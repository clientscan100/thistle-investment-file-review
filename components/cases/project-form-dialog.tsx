'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { Pencil, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Spinner } from '@/components/ui/spinner'
import { createProject, renameProject } from '@/app/actions/projects'
import { PROJECT_REF_MAX_LENGTH } from '@/lib/cases/constants'

type Props = { mode: 'create'; clientId: string } | { mode: 'edit'; project: { id: string; project_ref: string } }

export function ProjectFormDialog(props: Props) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const creating = props.mode === 'create'

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const ref = String(new FormData(e.currentTarget).get('project_ref') ?? '')
    setError(null)
    startTransition(async () => {
      const result = props.mode === 'create' ? await createProject(props.clientId, ref) : await renameProject(props.project.id, ref)
      if (!result.ok) return setError(result.error)
      setOpen(false)
      toast.success(creating ? 'Project added' : 'Project renamed')
      router.refresh()
    })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (setOpen(o), setError(null))}>
      <DialogTrigger asChild>
        {props.mode === 'create' ? (
          <Button variant="outline">
            <Plus aria-hidden="true" />
            Add project
          </Button>
        ) : (
          <Button variant="ghost" size="icon-sm" aria-label={`Rename project ${props.project.project_ref}`}>
            <Pencil aria-hidden="true" />
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{creating ? 'Add project' : 'Rename project'}</DialogTitle>
          <DialogDescription>
            {creating ? 'A project groups related cases for this client.' : 'Cases in this project stay in it.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          {error ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <div className="flex flex-col gap-2">
            <Label htmlFor="project_ref">Project reference</Label>
            <Input
              id="project_ref"
              name="project_ref"
              required
              maxLength={PROJECT_REF_MAX_LENGTH}
              defaultValue={props.mode === 'edit' ? props.project.project_ref : ''}
              autoComplete="off"
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? <Spinner /> : null}
              {creating ? 'Add project' : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
