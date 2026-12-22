'use client'

import { useState, useTransition } from 'react'
import { Plus, RotateCcw, X } from 'lucide-react'
import { toast } from 'sonner'
import type { ActionResult } from '@/app/actions/firm'
import { addProduct, removeProduct, restoreProduct } from '@/app/actions/iaat'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { Product } from '@/lib/iaat/types'

function useAction() {
  const [pending, start] = useTransition()
  const run = (action: () => Promise<ActionResult>, onDone?: () => void) =>
    start(async () => {
      const result = await action()
      if (!result.ok) return void toast.error(result.error)
      onDone?.()
    })
  return { pending, run }
}

export function RemoveProductButton({ caseId, productId, name }: { caseId: string; productId: string; name: string }) {
  const { pending, run } = useAction()
  return (
    <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => removeProduct(caseId, productId))}>
      <X aria-hidden="true" />
      Remove<span className="sr-only"> {name}</span>
    </Button>
  )
}

export function RemovedProducts({ caseId, products }: { caseId: string; products: Product[] }) {
  const { pending, run } = useAction()
  if (!products.length) return null
  return (
    <ul className="flex flex-col gap-2">
      {products.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {p.name} was removed.
          <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => restoreProduct(caseId, p.id))}>
            <RotateCcw aria-hidden="true" />
            Put back<span className="sr-only"> {p.name}</span>
          </Button>
        </li>
      ))}
    </ul>
  )
}

export function AddProductButton({ caseId }: { caseId: string }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const { pending, run } = useAction()

  function close() {
    setOpen(false)
    setName('')
  }

  return (
    <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Plus aria-hidden="true" />
          Add a product
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            run(() => addProduct(caseId, name), close)
          }}
        >
          <DialogHeader>
            <DialogTitle>Add a product</DialogTitle>
            <DialogDescription>For a recommended product that was missed. You fill in its answers yourself.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="product-name">Product name</Label>
            <Input id="product-name" value={name} maxLength={200} required onChange={(e) => setName(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              Add product
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
