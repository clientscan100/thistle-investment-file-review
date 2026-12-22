'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { RotateCw, Trash2 } from 'lucide-react'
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
import { Spinner } from '@/components/ui/spinner'
import { deleteDocument } from '@/app/actions/documents'
import { OpenFileButton } from '@/components/documents/open-file-button'
import { useCaseStatus } from '@/components/cases/use-case-status'
import type { ExtractionStatus } from '@/components/documents/extraction-status-badge'

export function DocumentActions({ documentId, clientId, caseId, status }: { documentId: string; clientId: string; caseId: string; status: ExtractionStatus }) {
  const router = useRouter()
  // Not a transition: refreshes made during one are held back until it ends, which would hide the reading progress.
  const [rereading, setRereading] = useState(false)
  const [deleting, startDelete] = useTransition()
  const busy = status === 'pending' || status === 'running'
  useCaseStatus(caseId, rereading && !busy, (s) => s.documents.find((d) => d.id === documentId)?.status ?? 'missing', status)

  async function readAgain() {
    setRereading(true)
    try {
      const res = await fetch(`/api/documents/${documentId}/extract`, { method: 'POST' })
      if (res.ok) toast.success('Document read again.')
      else {
        const body = (await res.json().catch(() => ({}))) as { error?: string }
        toast.error(body.error ?? 'Could not read the document.')
      }
    } catch {
      toast.error('The connection was lost. The document may still be being read.')
    } finally {
      setRereading(false)
      router.refresh()
    }
  }

  return (
    <>
      <OpenFileButton />
      <Button
        variant="outline"
        disabled={busy || rereading}
        onClick={() => void readAgain()}
      >
        {rereading || busy ? <Spinner /> : <RotateCw aria-hidden="true" />}
        {rereading || busy ? 'Reading…' : status === 'failed' ? 'Retry' : 'Read again'}
      </Button>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="outline" className="text-destructive hover:text-destructive">
            <Trash2 aria-hidden="true" />
            <span className="sr-only md:not-sr-only">Delete</span>
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this document?</AlertDialogTitle>
            <AlertDialogDescription>The file and its extracted content will be permanently removed.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault()
                startDelete(async () => {
                  const result = await deleteDocument(documentId)
                  if (!result.ok) return void toast.error(result.error)
                  toast.success('Document deleted')
                  router.replace(`/dashboard/clients/${clientId}/cases/${caseId}`)
                })
              }}
            >
              Delete document
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
