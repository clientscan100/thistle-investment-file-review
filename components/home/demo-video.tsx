'use client'

import { useEffect, useRef, useState } from 'react'
import { Play } from 'lucide-react'

export function DemoVideo({ describedBy, autoPlay = false }: { describedBy: string; autoPlay?: boolean }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [started, setStarted] = useState(false)

  useEffect(() => {
    if (!autoPlay) return
    // Muted, and opened by a click, so the browser allows it. If it does not, the Play button stays.
    videoRef.current?.play().catch(() => {})
  }, [autoPlay])

  function play() {
    const video = videoRef.current
    if (!video) return
    setStarted(true)
    video.focus()
    video.play().catch(() => setStarted(false))
  }

  return (
    <div className="relative overflow-hidden rounded-lg border border-border bg-brand shadow-lg">
      <video
        ref={videoRef}
        className="block aspect-video w-full"
        src="/video/filetrace-demo.mp4"
        poster="/video/filetrace-demo-poster.jpg"
        width={1920}
        height={1080}
        preload="metadata"
        muted
        playsInline
        controls={started}
        tabIndex={started ? 0 : -1}
        onPlay={() => setStarted(true)}
        aria-label="FileTrace demo video, 54 seconds, no sound"
        aria-describedby={describedBy}
      />
      {!started ? (
        <button
          type="button"
          onClick={play}
          className="group absolute inset-0 flex items-end justify-center pb-[9%] focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-ring"
        >
          <span className="flex items-center gap-3 rounded-full bg-primary px-5 py-2.5 text-base font-medium transition-colors group-hover:bg-brand md:px-6 md:py-4 text-primary-foreground shadow-lg">
            <Play className="size-5 fill-current" aria-hidden="true" />
            Watch the demo
            <span className="tabular-nums text-primary-foreground/80">0:54</span>
          </span>
        </button>
      ) : null}
    </div>
  )
}
