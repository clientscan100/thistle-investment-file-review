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
import { createCase, updateCase } from '@/app/actions/cases'
import { CASE_REF_MAX_LENGTH } from '@/lib/cases/constants'

type Initial = { id: string; case_ref: string; project_ref: string | null }

export function CaseFormDialog({ mode, clientId, initial }: { mode: 'create' | 'edit'; clientId: string; initial?: Initial }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const input = { case_ref: String(f.get('case_ref') ?? ''), project_ref: String(f.get('project_ref') ?? '') }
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
    <Dialog open={open} onOpenChange={(o) => (setOpen(o), setError(null))}>
      <DialogTrigger asChild>
        {mode === 'create' ? (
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
              maxLength={CASE_REF_MAX_LENGTH}
              defaultValue={initial?.case_ref ?? ''}
              autoComplete="off"
              className="font-mono"
              aria-describedby="case_ref_hint"
            />
            <p id="case_ref_hint" className="text-xs text-muted-foreground">
              Up to {CASE_REF_MAX_LENGTH} characters.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="project_ref">Project reference</Label>
            <Input id="project_ref" name="project_ref" maxLength={100} defaultValue={initial?.project_ref ?? ''} autoComplete="off" />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? <Spinner /> : null}
              {mode === 'create' ? 'Add case' : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
