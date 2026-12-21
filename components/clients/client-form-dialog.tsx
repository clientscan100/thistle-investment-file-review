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
  legal_entity_name: string
  registered_address: string | null
  company_number: string | null
  reference: string | null
  primary_contact_name: string | null
  primary_contact_email: string | null
  secondary_contact_name: string | null
  secondary_contact_email: string | null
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
    const get = (name: string) => String(f.get(name) ?? '')
    const input: ClientInput = {
      legal_entity_name: get('legal_entity_name'),
      registered_address: get('registered_address'),
      company_number: get('company_number'),
      reference: get('reference'),
      primary_contact_name: get('primary_contact_name'),
      primary_contact_email: get('primary_contact_email'),
      secondary_contact_name: get('secondary_contact_name'),
      secondary_contact_email: get('secondary_contact_email'),
      notes: get('notes'),
    }
    setError(null)
    startTransition(async () => {
      if (mode === 'create') {
        const result = await createClientRecord(input)
        if (!result.ok) return setError(result.error)
        setOpen(false)
        toast.success('Client added')
        router.push('/dashboard')
        router.refresh()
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
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{mode === 'create' ? 'Add corporate client' : 'Edit corporate client'}</DialogTitle>
          <DialogDescription>Only the legal entity name is required.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-5">
          {error ? (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          <fieldset className="flex flex-col gap-4">
            <legend className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Entity</legend>
            <Field
              id="legal_entity_name"
              label="Legal entity name"
              defaultValue={initial?.legal_entity_name}
              required
              maxLength={200}
            />
            <div className="flex flex-col gap-2">
              <Label htmlFor="registered_address">Registered address</Label>
              <Textarea
                id="registered_address"
                name="registered_address"
                rows={3}
                maxLength={500}
                defaultValue={initial?.registered_address ?? ''}
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                id="company_number"
                label="Company number"
                defaultValue={initial?.company_number}
                maxLength={20}
                autoCapitalize="characters"
                className="font-mono"
              />
              <Field id="reference" label="Client reference number" defaultValue={initial?.reference} maxLength={100} />
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-4">
            <legend className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Primary contact</legend>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="primary_contact_name" label="Name" defaultValue={initial?.primary_contact_name} maxLength={200} />
              <Field
                id="primary_contact_email"
                label="Email"
                type="email"
                defaultValue={initial?.primary_contact_email}
                maxLength={254}
              />
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-4">
            <legend className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">Secondary contact</legend>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field id="secondary_contact_name" label="Name" defaultValue={initial?.secondary_contact_name} maxLength={200} />
              <Field
                id="secondary_contact_email"
                label="Email"
                type="email"
                defaultValue={initial?.secondary_contact_email}
                maxLength={254}
              />
            </div>
          </fieldset>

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
}: { id: string; label: string; defaultValue?: string | null } & Omit<React.ComponentProps<'input'>, 'defaultValue' | 'id'>) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} defaultValue={defaultValue ?? ''} {...rest} />
    </div>
  )
}
