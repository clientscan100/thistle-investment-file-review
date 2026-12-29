'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { Download, GripHorizontal } from 'lucide-react'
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

  const windowRef = useRef<HTMLDivElement>(null)
  const [offset, setOffset] = useState({ x: 0, y: 0 })

  /** Moves the window, keeping at least the title bar on screen so it can always be grabbed again. */
  const moveBy = useCallback((from: { x: number; y: number }, rect: DOMRect, dx: number, dy: number) => {
    const grip = 120
    const left = Math.min(Math.max(rect.left + dx, grip - rect.width), window.innerWidth - grip)
    const top = Math.min(Math.max(rect.top + dy, 0), window.innerHeight - 56)
    setOffset({ x: from.x + (left - rect.left), y: from.y + (top - rect.top) })
  }, [])

  const startDrag = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest('a, button:not([aria-label^="Move window"])')) return
      const el = windowRef.current
      if (!el) return
      e.preventDefault()
      const handle = e.currentTarget
      const rect = el.getBoundingClientRect()
      const from = offset
      const startX = e.clientX
      const startY = e.clientY
      handle.setPointerCapture(e.pointerId)
      const move = (ev: PointerEvent) => moveBy(from, rect, ev.clientX - startX, ev.clientY - startY)
      const end = () => {
        handle.removeEventListener('pointermove', move)
        handle.removeEventListener('pointerup', end)
        handle.removeEventListener('pointercancel', end)
      }
      handle.addEventListener('pointermove', move)
      handle.addEventListener('pointerup', end)
      handle.addEventListener('pointercancel', end)
    },
    [offset, moveBy],
  )

  const moveWithKeys = useCallback(
    (e: React.KeyboardEvent<HTMLButtonElement>) => {
      const step = e.shiftKey ? 160 : 40
      const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
      const el = windowRef.current
      if (!delta || !el) return
      e.preventDefault()
      moveBy(offset, el.getBoundingClientRect(), delta[0], delta[1])
    },
    [offset, moveBy],
  )

  return (
    <ViewerContext.Provider value={viewer}>
      {children}
      {/* Not modal, so the report behind stays readable, scrollable and clickable while the file is open. */}
      <Dialog open={visible} onOpenChange={setVisible} modal={false}>
        {file ? (
          <DialogContent
            ref={windowRef}
            style={{ left: `calc(50% + ${offset.x}px)`, top: `calc(50% + ${offset.y}px)` }}
            onInteractOutside={(e) => e.preventDefault()}
            className="flex h-[85dvh] w-[min(64rem,calc(100vw-1rem))] max-w-[calc(100vw-1rem)] flex-col gap-0 overflow-hidden p-0 shadow-2xl sm:min-h-72 sm:min-w-96 sm:max-w-[calc(100vw-1rem)] sm:resize"
          >
            <DialogHeader
              onPointerDown={startDrag}
              onDoubleClick={(e) => {
                if (!(e.target as HTMLElement).closest('button, a')) setOffset({ x: 0, y: 0 })
              }}
              className="cursor-grab touch-none select-none flex-row items-center justify-between gap-3 border-b py-3 pl-3 pr-12 text-left active:cursor-grabbing"
            >
              <button
                type="button"
                onKeyDown={moveWithKeys}
                aria-label="Move window. Use the arrow keys, or drag the title bar."
                title="Drag to move. Double-click the title bar to put it back in the middle."
                className="flex size-7 shrink-0 cursor-grab items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <GripHorizontal className="size-4" aria-hidden="true" />
              </button>
              <DialogTitle className="min-w-0 flex-1 truncate">{file.name}</DialogTitle>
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
