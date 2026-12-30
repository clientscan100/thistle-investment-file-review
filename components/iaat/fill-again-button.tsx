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
      <Hint label="Read the documents again and start the review again. Answers you have checked are cleared.">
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
          <DialogDescription>
            The sheet is filled in again from the documents below. Answers you have already accepted or changed, and any products you added or removed, are cleared once it finishes, so you review it from the start.
          </DialogDescription>
        </DialogHeader>
        <DocumentSetup caseId={caseId} documents={documents} submitLabel="Generate again" onStarted={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}
