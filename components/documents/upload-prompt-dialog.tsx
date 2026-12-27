'use client'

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
import { DateText } from '@/components/app/date-text'
import { formatBytes } from '@/lib/format'

export type UploadPrompt =
  | { kind: 'duplicate'; fileName: string; fileSize: number; existingSize: number; existingDate: string }
  | { kind: 'unreadable'; fileName: string }

export type UploadChoice = 'replace' | 'keep-both' | 'retry' | 'skip'

export function UploadPromptDialog({
  open,
  prompt,
  onChoose,
}: {
  open: boolean
  prompt: UploadPrompt | null
  onChoose: (choice: UploadChoice) => void
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onChoose('skip')}>
      <AlertDialogContent>
        {prompt?.kind === 'duplicate' ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>This file is already in this case</AlertDialogTitle>
              <AlertDialogDescription asChild>
                <div className="flex min-w-0 flex-col gap-3 leading-relaxed">
                  <p className="font-medium text-foreground wrap-anywhere">{prompt.fileName}</p>
                  <p>
                    The existing file was uploaded on <DateText value={prompt.existingDate} /> ({formatBytes(prompt.existingSize)}). The one
                    you are adding is {formatBytes(prompt.fileSize)}.
                  </p>
                  <p>
                    Replacing permanently removes the existing file and its extracted content. Keeping both adds a number to the new
                    file&apos;s name.
                  </p>
                </div>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Don&apos;t upload</AlertDialogCancel>
              <AlertDialogAction variant="outline" onClick={() => onChoose('keep-both')}>
                Keep both
              </AlertDialogAction>
              <AlertDialogAction onClick={() => onChoose('replace')}>Replace existing</AlertDialogAction>
            </AlertDialogFooter>
          </>
        ) : prompt?.kind === 'unreadable' ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>This file can&apos;t be opened</AlertDialogTitle>
              <AlertDialogDescription asChild>
                <div className="flex min-w-0 flex-col gap-3 leading-relaxed">
                  <p className="font-medium text-foreground wrap-anywhere">{prompt.fileName}</p>
                  <p>
                    It may be open in another program, such as Word, or have changed since you chose it. Close it there, then try
                    again.
                  </p>
                  <p>If it still doesn&apos;t work, skip it and choose the file again.</p>
                </div>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Skip this file</AlertDialogCancel>
              <AlertDialogAction onClick={() => onChoose('retry')}>Try again</AlertDialogAction>
            </AlertDialogFooter>
          </>
        ) : null}
      </AlertDialogContent>
    </AlertDialog>
  )
}
