'use client'

import type { MouseEvent, ReactNode } from 'react'
import { useRouter } from 'next/navigation'

/**
 * Mouse convenience only: each row must also contain a real link to `href`,
 * which is what keyboard and screen reader users rely on.
 */
export function ClickableRow({ href, children }: { href: string; children: ReactNode }) {
  const router = useRouter()

  function open(event: MouseEvent<HTMLTableRowElement>) {
    if (event.defaultPrevented) return
    // Menus and dialogs portalled out of the row still bubble their clicks here through React.
    if (!event.currentTarget.contains(event.target as Node)) return
    if ((event.target as Element).closest('a, button, input, select, textarea, label')) return

    const inNewTab = event.button === 1 || event.metaKey || event.ctrlKey
    if (inNewTab) {
      window.open(href, '_blank', 'noopener')
      return
    }
    if (event.button !== 0 || event.shiftKey || event.altKey) return
    // Dragging to copy text from a row ends in a click; don't navigate away.
    if (window.getSelection()?.toString()) return

    router.push(href)
  }

  return (
    <tr onClick={open} onAuxClick={open} className="cursor-pointer hover:bg-accent/60">
      {children}
    </tr>
  )
}
