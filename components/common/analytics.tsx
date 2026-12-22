'use client'

import { usePathname } from 'next/navigation'
import Script from 'next/script'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  CONSENT_SETTINGS_EVENT,
  GTM_ID,
  clearAnalyticsCookies,
  isMeasuredRoute,
  readConsent,
  saveConsent,
  type Consent,
} from '@/lib/analytics/consent'

/**
 * Loads the Google tag only after the visitor accepts, and only on public pages. Rejecting, or never answering,
 * means nothing from Google is loaded and no Google cookies are set.
 */
export function Analytics() {
  const pathname = usePathname()
  const measured = isMeasuredRoute(pathname)
  const [consent, setConsent] = useState<Consent | null | undefined>(undefined)
  const [reopened, setReopened] = useState(false)
  const bannerRef = useRef<HTMLElement>(null)
  const tagLoaded = useRef(false)

  useEffect(() => {
    const stored = readConsent()
    // Cookies from before the banner existed must not outlive a missing or refused consent.
    if (stored !== 'accepted') clearAnalyticsCookies()
    setConsent(stored)
    const reopen = () => setReopened(true)
    window.addEventListener(CONSENT_SETTINGS_EVENT, reopen)
    return () => window.removeEventListener(CONSENT_SETTINGS_EVENT, reopen)
  }, [])

  const tagActive = consent === 'accepted' && measured
  useEffect(() => {
    if (tagActive) tagLoaded.current = true
    // The tag keeps running after a client-side move, so leaving the public pages needs a full page load to drop it.
    else if (tagLoaded.current) window.location.reload()
  }, [tagActive])

  useEffect(() => {
    if (reopened) bannerRef.current?.focus()
  }, [reopened])

  function choose(choice: Consent) {
    const withdrawing = choice === 'rejected' && tagLoaded.current
    saveConsent(choice)
    if (choice === 'rejected') clearAnalyticsCookies()
    setConsent(choice)
    setReopened(false)
    if (withdrawing) window.location.reload()
  }

  const showBanner = measured && consent !== undefined && (consent === null || reopened)

  return (
    <>
      {tagActive ? (
        <>
          <Script id="google-tag-init" strategy="afterInteractive">
            {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
dataLayer.push({'gtm.start': new Date().getTime(), event: 'gtm.js'});`}
          </Script>
          <Script id="google-tag" async src={`https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`} strategy="afterInteractive" />
        </>
      ) : null}

      {showBanner ? (
        <section
          ref={bannerRef}
          tabIndex={-1}
          aria-labelledby="cookie-banner-title"
          className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background p-4 shadow-lg outline-none sm:inset-x-auto sm:bottom-4 sm:left-4 sm:max-w-md sm:rounded-lg sm:border"
        >
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <h2 id="cookie-banner-title" className="font-serif text-base font-semibold text-brand">
                Cookies on this page
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground text-pretty">
                With your permission we use Google Tag Manager to see how this public page is used. It never runs once you
                sign in, so nothing about your clients or files is shared.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="brand" onClick={() => choose('accepted')}>
                Accept
              </Button>
              <Button variant="outline" onClick={() => choose('rejected')}>
                Reject
              </Button>
            </div>
          </div>
        </section>
      ) : null}
    </>
  )
}
