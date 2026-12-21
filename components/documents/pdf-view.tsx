'use client'

import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { Spinner } from '@/components/ui/spinner'

export function PdfView({ blob, onError }: { blob: Blob; onError: () => void }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null)

  useEffect(() => {
    let cancelled = false
    let destroy: (() => void) | undefined
    async function load() {
      const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).toString()
      const data = new Uint8Array(await blob.arrayBuffer())
      if (cancelled) return
      const task = pdfjs.getDocument({ data, wasmUrl: '/pdfjs/wasm/', standardFontDataUrl: '/pdfjs/standard_fonts/' })
      destroy = () => void task.destroy()
      const doc = await task.promise
      if (!cancelled) setPdf(doc)
    }
    load().catch((err) => {
      if (cancelled) return
      console.error('[documents] pdf view failed', err)
      onError()
    })
    return () => {
      cancelled = true
      destroy?.()
    }
  }, [blob, onError])

  if (!pdf) {
    return (
      <div className="flex justify-center p-10">
        <Spinner />
      </div>
    )
  }
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      {Array.from({ length: pdf.numPages }, (_, i) => (
        <PdfPage key={i} pdf={pdf} number={i + 1} />
      ))}
    </div>
  )
}

/** Draws a page only while it is near the viewport, so long files do not exhaust memory. */
function PdfPage({ pdf, number }: { pdf: PDFDocumentProxy; number: number }) {
  const holder = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(false)
  const [ratio, setRatio] = useState(210 / 297)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { rootMargin: '800px 0px' })
    if (holder.current) observer.observe(holder.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!visible) return
    let cancelled = false
    let cancelRender: (() => void) | undefined
    async function draw() {
      const page = await pdf.getPage(number)
      if (cancelled || !canvas.current || !holder.current) return
      const base = page.getViewport({ scale: 1 })
      setRatio(base.width / base.height)
      const scale = (holder.current.clientWidth / base.width) * Math.min(window.devicePixelRatio || 1, 2)
      const viewport = page.getViewport({ scale: Math.max(scale, 1.5) })
      canvas.current.width = Math.floor(viewport.width)
      canvas.current.height = Math.floor(viewport.height)
      const render = page.render({ canvas: canvas.current, viewport })
      cancelRender = () => render.cancel()
      await render.promise
    }
    draw().catch((err) => {
      if (cancelled) return
      console.error('[documents] pdf page failed', err)
      setFailed(true)
    })
    return () => {
      cancelled = true
      cancelRender?.()
    }
  }, [visible, pdf, number])

  return (
    <div ref={holder} className="overflow-hidden rounded border bg-card" style={{ aspectRatio: ratio }}>
      {failed ? (
        <p className="p-6 text-sm text-muted-foreground">Page {number} could not be shown. Download the file to see it.</p>
      ) : visible ? (
        <canvas ref={canvas} role="img" aria-label={`Page ${number} of ${pdf.numPages}`} className="size-full" />
      ) : null}
    </div>
  )
}
