'use client'

import { CONSENT_SETTINGS_EVENT } from '@/lib/analytics/consent'

const DEFAULT_CLASSES =
  'text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50'

export function CookieSettingsButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(CONSENT_SETTINGS_EVENT))}
      className={className ?? DEFAULT_CLASSES}
    >
      Cookie settings
    </button>
  )
}
