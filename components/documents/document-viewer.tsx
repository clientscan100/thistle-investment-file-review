'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { Download } from 'lucide-react'
import { toast } from 'sonner'
import { getDocumentUrl } from '@/app/actions/documents'
import { PdfView } from '@/components/documents/pdf-view'
import { WordView } from '@/components/documents/word-view'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

type OpenFile = { name: string; mimeType: string; blob: Blob; url: string; text: string | null }

type DocumentViewer = {
  /** Opens the original file, at a page when it is a PDF. */
  open: (page?: number) => void
  opening: boolean
}

const ViewerContext = createContext<DocumentViewer | null>(null)

export function useDocumentViewer() {
  return useContext(ViewerContext)
}

/**
 * Holds the one dialog that shows the original file, so the Open file button and every
 * "View page" button in the report share it. The file is fetched once and kept until the page closes.
 */
export function DocumentViewerProvider({ documentId, children }: { documentId: string; children: React.ReactNode }) {
  const [file, setFile] = useState<OpenFile | null>(null)
  const [visible, setVisible] = useState(false)
  const [page, setPage] = useState<number | null>(null)
  const [failed, setFailed] = useState(false)
  const [opening, startOpen] = useTransition()
  const loaded = useRef<OpenFile | null>(null)
  const onError = useCallback(() => setFailed(true), [])

  useEffect(
    () => () => {
      if (loaded.current) URL.revokeObjectURL(loaded.current.url)
    },
    [],
  )

  const open = useCallback(
    (target?: number) => {
      setPage(target ?? null)
      setFailed(false)
      if (loaded.current) return void setVisible(true)
      startOpen(async () => {
        try {
          const result = await getDocumentUrl(documentId)
          if (!result.ok) return void toast.error(result.error)
          const { url, name, mimeType } = result.data!
          const res = await fetch(url)
          if (!res.ok) throw new Error(`Storage returned ${res.status}`)
          const blob = await res.blob()
          const text = mimeType === 'text/plain' ? await blob.text() : null
          const next: OpenFile = { name, mimeType, blob, text, url: URL.createObjectURL(blob) }
          loaded.current = next
          setFile(next)
          setVisible(true)
        } catch (err) {
          console.error('[documents] open failed', err)
          toast.error('Could not open the file. Please try again.')
        }
      })
    },
    [documentId],
  )

  const viewer = useMemo(() => ({ open, opening }), [open, opening])

  return (
    <ViewerContext.Provider value={viewer}>
      {children}
      <Dialog open={visible} onOpenChange={setVisible}>
        {file ? (
          <DialogContent className="flex h-[92dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-6xl">
            <DialogHeader className="flex-row items-center justify-between gap-4 border-b py-3 pl-5 pr-12 text-left">
              <DialogTitle className="min-w-0 truncate">{file.name}</DialogTitle>
              <DialogDescription className="sr-only">
                {page !== null && file.mimeType === 'application/pdf' ? `The original uploaded file, at page ${page}.` : 'The original uploaded file.'}
              </DialogDescription>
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
                <FileView file={file} page={page} onError={onError} />
              )}
            </div>
          </DialogContent>
        ) : null}
      </Dialog>
    </ViewerContext.Provider>
  )
}

function FileView({ file, page, onError }: { file: OpenFile; page: number | null; onError: () => void }) {
  if (file.mimeType === 'application/pdf') return <PdfView blob={file.blob} initialPage={page ?? undefined} onError={onError} />
  if (file.text !== null) return <pre className="whitespace-pre-wrap break-words font-mono text-sm leading-relaxed">{file.text}</pre>
  if (file.mimeType.startsWith('image/')) {
    // eslint-disable-next-line @next/next/no-img-element -- a local blob URL, which next/image cannot optimise
    return <img src={file.url} alt={file.name} onError={onError} className="mx-auto h-auto max-w-full" />
  }
  return <WordView blob={file.blob} onError={onError} />
}
