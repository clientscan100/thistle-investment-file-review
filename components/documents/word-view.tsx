'use client'

import { useEffect, useRef, useState } from 'react'
import { Spinner } from '@/components/ui/spinner'

const SAFE_LINK = /^(https?:|mailto:|tel:|#)/i

export function WordView({ blob, onError }: { blob: Blob; onError: () => void }) {
  const container = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    async function load() {
      const { renderAsync } = await import('docx-preview')
      const target = document.createElement('div')
      // Alternative chunks are raw HTML embedded in the file, so they are never rendered.
      await renderAsync(blob, target, undefined, { renderAltChunks: false })
      if (cancelled) return
      for (const link of target.querySelectorAll('a[href]')) {
        if (!SAFE_LINK.test(link.getAttribute('href') ?? '')) link.removeAttribute('href')
        else if (!link.getAttribute('href')?.startsWith('#')) {
          link.setAttribute('target', '_blank')
          link.setAttribute('rel', 'noopener noreferrer')
        }
      }
      container.current?.replaceChildren(target)
      setReady(true)
    }
    load().catch((err) => {
      if (cancelled) return
      console.error('[documents] word view failed', err)
      onError()
    })
    return () => {
      cancelled = true
    }
  }, [blob, onError])

  return (
    <>
      {ready ? null : (
        <div className="flex justify-center p-10">
          <Spinner />
        </div>
      )}
      <div ref={container} className="w-fit min-w-full [&_.docx-wrapper]:bg-transparent! [&_.docx-wrapper]:p-0!" />
    </>
  )
}
