'use client'

import { createContext, useContext, useMemo } from 'react'
import { DEFAULT_DISPLAY_PREFS, type DisplayPrefs } from '@/lib/display-prefs'
import { makeFormatters } from '@/lib/format'

const DisplayPrefsContext = createContext<DisplayPrefs>(DEFAULT_DISPLAY_PREFS)

export function DisplayPrefsProvider({ prefs, children }: { prefs: DisplayPrefs; children: React.ReactNode }) {
  return <DisplayPrefsContext value={prefs}>{children}</DisplayPrefsContext>
}

export function useDisplayPrefs() {
  return useContext(DisplayPrefsContext)
}

/** For client components: dates in the signed-in person's chosen format and time zone. */
export function useFormatters() {
  const prefs = useDisplayPrefs()
  return useMemo(() => makeFormatters(prefs), [prefs])
}
