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
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { createCase, updateCase } from '@/app/actions/cases'
import { CASE_REF_MAX_LENGTH, PROJECT_REF_MAX_LENGTH } from '@/lib/cases/constants'

type Initial = { id: string; case_ref: string; project_id: string | null }

export type ProjectOption = { id: string; project_ref: string }

const NO_PROJECT = 'none'
const NEW_PROJECT = 'new'

export function CaseFormDialog({
  mode,
  clientId,
  projects,
  initial,
  project,
}: {
  mode: 'create' | 'edit'
  clientId: string
  projects: ProjectOption[]
  initial?: Initial
  /** Preselects a project and renders the compact trigger used inside a project group. */
  project?: ProjectOption
}) {
  const initialProject = initial?.project_id ?? project?.id ?? NO_PROJECT
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [projectChoice, setProjectChoice] = useState(initialProject)
  const [refLength, setRefLength] = useState(initial?.case_ref.length ?? 0)
  const [pending, startTransition] = useTransition()
  const refTooLong = refLength > CASE_REF_MAX_LENGTH

  function onOpenChange(next: boolean) {
    setOpen(next)
    setError(null)
    if (next) {
      setProjectChoice(initialProject)
      setRefLength(initial?.case_ref.length ?? 0)
    }
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    if (refTooLong) return
    const newProjectRef = String(f.get('new_project_ref') ?? '').trim()
    if (projectChoice === NEW_PROJECT && !newProjectRef) return setError('Enter a reference for the new project.')
    const input = {
      case_ref: String(f.get('case_ref') ?? ''),
      project_id: projectChoice === NO_PROJECT || projectChoice === NEW_PROJECT ? null : projectChoice,
      new_project_ref: projectChoice === NEW_PROJECT ? newProjectRef : null,
    }
    setError(null)
    startTransition(async () => {
      if (mode === 'create') {
        const result = await createCase(clientId, input)
        if (!result.ok) return setError(result.error)
        setOpen(false)
        toast.success('Case added')
        router.push(`/dashboard/clients/${clientId}/cases/${result.data!.id}`)
      } else {
        const result = await updateCase(initial!.id, input)
        if (!result.ok) return setError(result.error)
        setOpen(false)
        toast.success('Case updated')
        router.refresh()
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        {mode === 'create' && project ? (
          <Button variant="ghost" size="sm" aria-label={`Add case to ${project.project_ref}`}>
            <Plus aria-hidden="true" />
            Add case
          </Button>
        ) : mode === 'create' ? (
          <Button>
            <Plus aria-hidden="true" />
            Add case
          </Button>
        ) : (
          <Button variant="outline">
            <Pencil aria-hidden="true" />
            Edit case
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === 'create' ? 'Add case' : 'Edit case'}</DialogTitle>
          <DialogDescription>Uploaded documents are grouped under the case reference.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          {error ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <div className="flex flex-col gap-2">
            <Label htmlFor="case_ref">Case reference</Label>
            <Input
              id="case_ref"
              name="case_ref"
              required
              defaultValue={initial?.case_ref ?? ''}
              onChange={(e) => setRefLength(e.currentTarget.value.length)}
              autoComplete="off"
              className="font-mono"
              aria-invalid={refTooLong || undefined}
              aria-describedby="case_ref_hint"
            />
            <p
              id="case_ref_hint"
              aria-live="polite"
              className={refTooLong ? 'text-xs font-medium text-destructive' : 'text-xs text-muted-foreground'}
            >
              {refTooLong
                ? `Too long: ${refLength} characters. Shorten it to ${CASE_REF_MAX_LENGTH} or fewer to save.`
                : `Up to ${CASE_REF_MAX_LENGTH} characters.`}
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="case_project">Project</Label>
            <Select value={projectChoice} onValueChange={setProjectChoice}>
              <SelectTrigger id="case_project" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_PROJECT}>No project</SelectItem>
                {projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.project_ref}
                  </SelectItem>
                ))}
                <SelectSeparator />
                <SelectItem value={NEW_PROJECT}>New project…</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {projectChoice === NEW_PROJECT ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="new_project_ref">New project reference</Label>
              <Input id="new_project_ref" name="new_project_ref" required maxLength={PROJECT_REF_MAX_LENGTH} autoComplete="off" />
            </div>
          ) : null}
          <DialogFooter>
            <Button type="submit" disabled={pending || refTooLong}>
              {pending ? <Spinner /> : null}
              {mode === 'create' ? 'Add case' : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
