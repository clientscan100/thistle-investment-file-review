'use client'

import { useState } from 'react'
import { Download } from 'lucide-react'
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
} from '@/components/ui/alert-dialog'
import { Hint } from '@/components/iaat/hint'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'

const FAILED = 'The Excel file could not be downloaded. Refresh the page and try again.'

/**
 * Fetches the file rather than linking to it: a plain link saves any error reply as a file,
 * and the v0 preview refuses downloads that start from a link.
 */
async function downloadSheet(caseId: string) {
  const response = await fetch(`/api/cases/${caseId}/iaat/export`, { cache: 'no-store' })
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null
    throw new Error(body?.error)
  }
  const encodedName = response.headers.get('content-disposition')?.match(/filename\*=UTF-8''([^;]+)/)?.[1]
  // Without a file name this is not the workbook, for example a sign-in page.
  if (!encodedName) throw new Error()

  const url = URL.createObjectURL(await response.blob())
  const link = document.createElement('a')
  link.href = url
  link.download = decodeURIComponent(encodedName)
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function DownloadButton({
  caseId,
  variant,
  className,
  unchecked = 0,
  toDecide = 0,
}: {
  caseId: string
  variant?: React.ComponentProps<typeof Button>['variant']
  className?: string
  /** Answers nobody has accepted or changed yet. */
  unchecked?: number
  /** Answers that are conflicts, gaps or changed since they were decided. */
  toDecide?: number
}) {
  const [pending, setPending] = useState(false)
  const [confirming, setConfirming] = useState(false)

  async function download() {
    setConfirming(false)
    setPending(true)
    try {
      await downloadSheet(caseId)
    } catch (error) {
      const isNetworkError = error instanceof TypeError
      toast.error((!isNetworkError && error instanceof Error && error.message) || FAILED)
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <Hint label="Download the filled-in IAAT as an Excel file. Answers you have not checked are included as FileTrace found them.">
        <Button
          variant={variant}
          className={className}
          onClick={() => (unchecked > 0 ? setConfirming(true) : void download())}
          disabled={pending}
          aria-busy={pending}
        >
          {pending ? <Spinner className="size-4" /> : <Download aria-hidden="true" />}
          Download Excel
        </Button>
      </Hint>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Download before everything is checked?</AlertDialogTitle>
            <AlertDialogDescription>
              {unchecked} {unchecked === 1 ? 'answer has' : 'answers have'} not been accepted or changed yet
              {toDecide > 0 ? `, and ${toDecide} ${toDecide === 1 ? 'needs' : 'need'} a decision` : ''}. Unchecked answers are
              downloaded as FileTrace found them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep reviewing</AlertDialogCancel>
            <AlertDialogAction onClick={() => void download()}>Download anyway</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
