'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { ExternalLink, RotateCw, Trash2 } from 'lucide-react'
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
import { deleteDocument, getDocumentUrl } from '@/app/actions/documents'
import type { ExtractionStatus } from '@/components/documents/extraction-status-badge'

export function DocumentActions({ documentId, clientId, caseId, status }: { documentId: string; clientId: string; caseId: string; status: ExtractionStatus }) {
  const router = useRouter()
  const [opening, startOpen] = useTransition()
  const [rereading, startReread] = useTransition()
  const [deleting, startDelete] = useTransition()
  const busy = status === 'pending' || status === 'running'

  return (
    <>
      <Button
        variant="outline"
        disabled={opening}
        onClick={() =>
          startOpen(async () => {
            const tab = window.open('', '_blank')
            const result = await getDocumentUrl(documentId)
            if (!result.ok) {
              tab?.close()
              return void toast.error(result.error)
            }
            if (tab) {
              tab.opener = null
              tab.location.href = result.data!.url
            } else window.location.href = result.data!.url
          })
        }
      >
        {opening ? <Spinner /> : <ExternalLink aria-hidden="true" />}
        Open file
      </Button>
      <Button
        variant="outline"
        disabled={busy || rereading}
        onClick={() =>
          startReread(async () => {
            const res = await fetch(`/api/documents/${documentId}/extract`, { method: 'POST' })
            if (!res.ok) {
              const body = (await res.json().catch(() => ({}))) as { error?: string }
              toast.error(body.error ?? 'Could not read the document.')
            } else toast.success('Document read again.')
            router.refresh()
          })
        }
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
