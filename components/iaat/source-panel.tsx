'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { ExternalLink } from 'lucide-react'
import useSWR from 'swr'
import { getDocumentText, getDocumentUrl } from '@/app/actions/documents'
import { BlockMarkdown } from '@/components/documents/block-markdown'
import { Spinner } from '@/components/ui/spinner'
import { piecesInQuote } from '@/lib/iaat/quotes'
import { formatSource, type Evidence } from '@/lib/iaat/types'
import { cn } from '@/lib/utils'

type LoadedSource = { kind: 'pdf'; pdf: PDFDocumentProxy } | { kind: 'text'; paragraphs: string[] }

async function loadSource(documentId: string): Promise<LoadedSource> {
  const file = await getDocumentUrl(documentId)
  if (!file.ok) throw new Error(file.error)
  if (file.data!.mimeType === 'application/pdf') {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString()
    const res = await fetch(file.data!.url)
    if (!res.ok) throw new Error(`Storage returned ${res.status}`)
    const data = new Uint8Array(await res.arrayBuffer())
    const pdf = await pdfjs.getDocument({ data, wasmUrl: '/pdfjs/wasm/', standardFontDataUrl: '/pdfjs/standard_fonts/' }).promise
    return { kind: 'pdf', pdf }
  }
  const content = await getDocumentText(documentId)
  if (!content.ok) throw new Error(content.error)
  return { kind: 'text', paragraphs: content.data!.text.split(/\n\s*\n/).filter((p) => p.trim()) }
}

export function SourcePanel({ evidence, fileName, caseHref }: { evidence: Evidence; fileName?: string; caseHref: string }) {
  const { data, error, isLoading } = useSWR(['iaat-source', evidence.documentId], ([, id]) => loadSource(id), {
    revalidateOnFocus: false,
    revalidateIfStale: false,
    revalidateOnReconnect: false,
  })

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-col gap-2 border-b border-border px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col">
            <h2 className="font-serif text-base font-semibold text-brand">{formatSource(evidence)}</h2>
            {fileName ? (
              <p className="truncate text-xs text-muted-foreground" title={fileName}>
                File: {fileName}
              </p>
            ) : null}
            {evidence.heading ? <p className="truncate text-xs text-muted-foreground">Under &ldquo;{evidence.heading}&rdquo;</p> : null}
          </div>
          <Link
            href={`${caseHref}/documents/${evidence.documentId}`}
            target="_blank"
            className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Open document
            <ExternalLink className="size-3.5" aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </Link>
        </div>
        <blockquote className="max-h-24 overflow-auto whitespace-pre-line text-sm leading-relaxed text-foreground">
          &ldquo;{evidence.quote}&rdquo;
        </blockquote>
      </div>
      <div data-source-scroller className="min-h-0 flex-1 overflow-auto bg-muted p-3" tabIndex={0} role="region" aria-label="Source page">
        {error ? (
          <p className="p-4 text-sm text-muted-foreground">The document could not be shown here. Use Open document instead.</p>
        ) : isLoading || !data ? (
          <div className="flex justify-center p-10">
            <Spinner />
          </div>
        ) : data.kind === 'pdf' ? (
          <PdfSource key={`${evidence.documentId}-${evidence.page}`} pdf={data.pdf} page={evidence.page ?? 1} quote={evidence.quote} />
        ) : (
          <TextSource paragraphs={data.paragraphs} quote={evidence.quote} />
        )}
      </div>
    </div>
  )
}

/** scrollIntoView would also move the list of questions, so only this panel is scrolled. */
function scrollPanelTo(mark: HTMLElement | null) {
  const scroller = mark?.closest<HTMLElement>('[data-source-scroller]')
  if (!mark || !scroller) return
  const offset = mark.getBoundingClientRect().top - scroller.getBoundingClientRect().top
  scroller.scrollTop += offset - scroller.clientHeight / 3
}

type Box = { left: number; top: number; width: number; height: number }

function PdfSource({ pdf, page: number, quote }: { pdf: PDFDocumentProxy; page: number; quote: string }) {
  const holder = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const firstMark = useRef<HTMLDivElement>(null)
  const [ratio, setRatio] = useState(210 / 297)
  const [boxes, setBoxes] = useState<Box[] | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    let cancelRender: (() => void) | undefined
    async function draw() {
      const page = await pdf.getPage(number)
      if (cancelled || !canvas.current || !holder.current) return
      const base = page.getViewport({ scale: 1 })
      setRatio(base.width / base.height)
      const scale = Math.max(1.5, (holder.current.clientWidth / base.width) * Math.min(window.devicePixelRatio || 1, 2))
      const viewport = page.getViewport({ scale })
      canvas.current.width = Math.floor(viewport.width)
      canvas.current.height = Math.floor(viewport.height)
      const render = page.render({ canvas: canvas.current, viewport })
      cancelRender = () => render.cancel()
      await render.promise
    }
    draw().catch((err) => {
      if (cancelled) return
      console.error('[iaat] source page failed', err)
      setFailed(true)
    })
    return () => {
      cancelled = true
      cancelRender?.()
    }
  }, [pdf, number])

  useEffect(() => {
    let cancelled = false
    async function mark() {
      const page = await pdf.getPage(number)
      const { items } = await page.getTextContent()
      const runs = items.flatMap((i) => ('str' in i ? [i] : []))
      const hits = piecesInQuote(runs.map((r) => r.str), quote)
      const view = page.getViewport({ scale: 1 })
      const found = [...hits].map((i) => {
        const [, , , , x, y] = runs[i].transform as number[]
        const height = runs[i].height || 10
        const [x1, y1] = view.convertToViewportPoint(x, y - height * 0.2) as number[]
        const [x2, y2] = view.convertToViewportPoint(x + runs[i].width, y + height) as number[]
        return {
          left: (Math.min(x1, x2) / view.width) * 100,
          top: (Math.min(y1, y2) / view.height) * 100,
          width: (Math.abs(x2 - x1) / view.width) * 100,
          height: (Math.abs(y2 - y1) / view.height) * 100,
        }
      })
      if (!cancelled) setBoxes(found)
    }
    mark().catch(() => {
      if (!cancelled) setBoxes([])
    })
    return () => {
      cancelled = true
    }
  }, [pdf, number, quote])

  useEffect(() => {
    if (boxes?.length) scrollPanelTo(firstMark.current)
  }, [boxes])

  if (failed) return <p className="p-4 text-sm text-muted-foreground">Page {number} could not be shown. Use Open document instead.</p>
  return (
    <div className="flex flex-col gap-2">
      {boxes && !boxes.length ? (
        <p className="text-sm text-muted-foreground">The words are on this page but cannot be highlighted, usually because it is a scan or a table.</p>
      ) : null}
      <div ref={holder} className="relative overflow-hidden rounded border border-border bg-card" style={{ aspectRatio: ratio }}>
        <canvas ref={canvas} role="img" aria-label={`Page ${number}`} className="size-full" />
        {boxes?.map((b, i) => (
          <div
            key={i}
            ref={i === 0 ? firstMark : undefined}
            aria-hidden="true"
            className="absolute rounded-sm bg-warning/35 ring-1 ring-warning/60"
            style={{ left: `${b.left}%`, top: `${b.top}%`, width: `${b.width}%`, height: `${b.height}%` }}
          />
        ))}
      </div>
    </div>
  )
}

const CONTEXT_PARAGRAPHS = 6

/** Word files and images have no fixed page to draw, so the text around the quote is shown instead. */
function TextSource({ paragraphs, quote }: { paragraphs: string[]; quote: string }) {
  const hits = useMemo(() => piecesInQuote(paragraphs, quote), [paragraphs, quote])
  const firstHit = useRef<HTMLDivElement>(null)
  useEffect(() => scrollPanelTo(firstHit.current), [hits])
  if (!hits.size) return <p className="p-4 text-sm text-muted-foreground">The document has changed since the sheet was filled in. Fill in the sheet again to update this.</p>
  const firstIndex = Math.min(...hits)
  const first = Math.max(0, firstIndex - CONTEXT_PARAGRAPHS)
  const last = Math.max(...hits) + CONTEXT_PARAGRAPHS
  return (
    <div className="flex flex-col gap-1 rounded border border-border bg-card p-4 text-sm leading-relaxed">
      {paragraphs.slice(first, last + 1).map((p, i) => (
        <div key={first + i} ref={first + i === firstIndex ? firstHit : undefined} className={cn('px-2 py-1', hits.has(first + i) && 'rounded-sm bg-warning-muted text-warning-foreground')}>
          <BlockMarkdown>{p}</BlockMarkdown>
        </div>
      ))}
    </div>
  )
}
