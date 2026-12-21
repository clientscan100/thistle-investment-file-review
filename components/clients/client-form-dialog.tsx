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
import { Textarea } from '@/components/ui/textarea'
import { createClientRecord, updateClientRecord, type ClientInput } from '@/app/actions/clients'

type Initial = {
  id: string
  first_name: string
  last_name: string
  email: string | null
  phone: string | null
  date_of_birth: string | null
  reference: string | null
  notes: string | null
}

export function ClientFormDialog({ mode, initial }: { mode: 'create' | 'edit'; initial?: Initial }) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const input: ClientInput = {
      first_name: String(f.get('first_name') ?? ''),
      last_name: String(f.get('last_name') ?? ''),
      email: String(f.get('email') ?? ''),
      phone: String(f.get('phone') ?? ''),
      date_of_birth: String(f.get('date_of_birth') ?? ''),
      reference: String(f.get('reference') ?? ''),
      notes: String(f.get('notes') ?? ''),
    }
    setError(null)
    startTransition(async () => {
      if (mode === 'create') {
        const result = await createClientRecord(input)
        if (!result.ok) return setError(result.error)
        setOpen(false)
        router.push(`/dashboard/clients/${result.data!.id}`)
      } else {
        const result = await updateClientRecord(initial!.id, input)
        if (!result.ok) return setError(result.error)
        setOpen(false)
        toast.success('Client updated')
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
            Add client
          </Button>
        ) : (
          <Button variant="outline">
            <Pencil aria-hidden="true" />
            Edit details
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{mode === 'create' ? 'Add client' : 'Edit client'}</DialogTitle>
          <DialogDescription>Only first and last name are required.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          {error ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id="first_name" label="First name" defaultValue={initial?.first_name} required maxLength={100} />
            <Field id="last_name" label="Last name" defaultValue={initial?.last_name} required maxLength={100} />
            <Field id="email" label="Email" type="email" defaultValue={initial?.email ?? undefined} maxLength={254} />
            <Field id="phone" label="Phone" type="tel" defaultValue={initial?.phone ?? undefined} maxLength={40} />
            <Field id="date_of_birth" label="Date of birth" type="date" defaultValue={initial?.date_of_birth ?? undefined} />
            <Field id="reference" label="Client reference" defaultValue={initial?.reference ?? undefined} maxLength={100} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="notes">Notes</Label>
            <Textarea id="notes" name="notes" rows={3} maxLength={5000} defaultValue={initial?.notes ?? ''} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? <Spinner /> : null}
              {mode === 'create' ? 'Add client' : 'Save changes'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Field({
  id,
  label,
  defaultValue,
  ...rest
}: { id: string; label: string; defaultValue?: string | null } & React.ComponentProps<'input'>) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} defaultValue={defaultValue ?? ''} {...rest} />
    </div>
  )
}
