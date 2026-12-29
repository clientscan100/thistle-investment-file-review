'use client'

import { useRef, useState } from 'react'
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
import type { AssessmentReviewCounts } from '@/lib/iaat/summary-sheet'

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
  reviewCounts,
}: {
  caseId: string
  variant?: React.ComponentProps<typeof Button>['variant']
  className?: string
  reviewCounts: AssessmentReviewCounts
}) {
  const [pending, setPending] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const outstanding = reviewCounts.ready + reviewCounts.toDecide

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
          ref={trigger}
          variant={variant}
          className={className}
          onClick={() => (outstanding > 0 ? setConfirming(true) : void download())}
          disabled={pending}
          aria-busy={pending}
        >
          {pending ? <Spinner className="size-4" /> : <Download aria-hidden="true" />}
          Download Excel
        </Button>
      </Hint>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent onCloseAutoFocus={(event) => {
          if (!trigger.current || trigger.current.disabled) return
          event.preventDefault()
          trigger.current.focus()
        }}>
          <AlertDialogHeader>
            <AlertDialogTitle>Download before everything is checked?</AlertDialogTitle>
            <AlertDialogDescription>
              {outstanding} {outstanding === 1 ? 'item still needs' : 'items still need'} review: {reviewCounts.ready} ready to check and{' '}
              {reviewCounts.toDecide} needing a decision. The workbook includes these items as they currently appear in the assessment.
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
