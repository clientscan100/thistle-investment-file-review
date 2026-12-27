'use client'

import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { DocumentSetup, type SetupDocument } from '@/components/iaat/document-setup'
import { Hint } from '@/components/iaat/hint'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'

export function FillAgainButton({ caseId, documents }: { caseId: string; documents: SetupDocument[] }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Hint label="Read the documents again and refresh the answers. Your decisions are kept.">
        <DialogTrigger asChild>
          <Button variant="outline">
            <RefreshCw aria-hidden="true" />
            Generate again
          </Button>
        </DialogTrigger>
      </Hint>
      <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Generate again</DialogTitle>
          <DialogDescription>Your decisions are kept. Any that no longer match what the documents say will be marked for another look.</DialogDescription>
        </DialogHeader>
        <DocumentSetup caseId={caseId} documents={documents} submitLabel="Generate again" onStarted={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}
