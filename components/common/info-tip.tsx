'use client'

import { useState } from 'react'
import { Info } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

export function InfoTip({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <TooltipProvider>
      <Tooltip open={open} onOpenChange={setOpen}>
        <TooltipTrigger
          type="button"
          aria-label={label}
          // Radix tooltips close on click and never open on touch, so a tap has to open it explicitly.
          onClick={(e) => {
            e.preventDefault()
            setOpen(true)
          }}
          className="-m-1 inline-flex shrink-0 rounded-full p-1 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Info className="size-4" aria-hidden="true" />
        </TooltipTrigger>
        <TooltipContent side="bottom" sideOffset={4} collisionPadding={12} className="max-w-80 px-4 py-3 text-sm leading-relaxed text-pretty">
          <div className="flex flex-col gap-2">{children}</div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
