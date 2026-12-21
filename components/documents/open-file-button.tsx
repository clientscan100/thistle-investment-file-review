'use client'

import { useCallback, useState, useTransition } from 'react'
import { Download, FileText } from 'lucide-react'
import { toast } from 'sonner'
import { getDocumentUrl } from '@/app/actions/documents'
import { PdfView } from '@/components/documents/pdf-view'
import { WordView } from '@/components/documents/word-view'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'

type OpenFile = { name: string; mimeType: string; blob: Blob; url: string; text: string | null }

export function OpenFileButton({ documentId }: { documentId: string }) {
  const [file, setFile] = useState<OpenFile | null>(null)
  const [failed, setFailed] = useState(false)
  const [opening, startOpen] = useTransition()
  const onError = useCallback(() => setFailed(true), [])

  function open() {
    startOpen(async () => {
      try {
        const result = await getDocumentUrl(documentId)
        if (!result.ok) return void toast.error(result.error)
        const { url, name, mimeType } = result.data!
        const res = await fetch(url)
        if (!res.ok) throw new Error(`Storage returned ${res.status}`)
        const blob = await res.blob()
        const text = mimeType === 'text/plain' ? await blob.text() : null
        setFailed(false)
        setFile({ name, mimeType, blob, text, url: URL.createObjectURL(blob) })
      } catch (err) {
        console.error('[documents] open failed', err)
        toast.error('Could not open the file. Please try again.')
      }
    })
  }

  function close() {
    if (file) URL.revokeObjectURL(file.url)
    setFile(null)
  }

  return (
    <>
      <Button variant="outline" disabled={opening} onClick={open}>
        {opening ? <Spinner /> : <FileText aria-hidden="true" />}
        Open file
      </Button>
      <Dialog open={file !== null} onOpenChange={(next) => !next && close()}>
        {file ? (
          <DialogContent className="flex h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl">
            <DialogHeader className="flex-row items-center justify-between gap-4 border-b py-3 pl-5 pr-12 text-left">
              <DialogTitle className="min-w-0 truncate">{file.name}</DialogTitle>
              <DialogDescription className="sr-only">The original uploaded file.</DialogDescription>
              <Button asChild variant="outline" size="sm">
                <a href={file.url} download={file.name}>
                  <Download aria-hidden="true" />
                  Download
                </a>
              </Button>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-auto bg-muted p-3 md:p-6" tabIndex={0} role="region" aria-label="File contents">
              {failed ? (
                <p className="p-6 text-center text-sm text-muted-foreground">
                  This file could not be shown here. Use Download to open it on your computer.
                </p>
              ) : (
                <FileView file={file} onError={onError} />
              )}
            </div>
          </DialogContent>
        ) : null}
      </Dialog>
    </>
  )
}

function FileView({ file, onError }: { file: OpenFile; onError: () => void }) {
  if (file.mimeType === 'application/pdf') return <PdfView blob={file.blob} onError={onError} />
  if (file.text !== null) return <pre className="whitespace-pre-wrap break-words font-mono text-sm leading-relaxed">{file.text}</pre>
  if (file.mimeType.startsWith('image/')) {
    // eslint-disable-next-line @next/next/no-img-element -- a local blob URL, which next/image cannot optimise
    return <img src={file.url} alt={file.name} onError={onError} className="mx-auto h-auto max-w-full" />
  }
  return <WordView blob={file.blob} onError={onError} />
}
