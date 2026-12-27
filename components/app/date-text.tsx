'use client'

import { useFormatters } from '@/components/app/display-prefs-provider'

/** A date, or a date and time, in the signed-in person's chosen format and time zone. Works from server and client components. */
export function DateText({ value, time = false }: { value: string | null | undefined; time?: boolean }) {
  const { formatDate, formatDateTime } = useFormatters()
  return <>{time ? formatDateTime(value) : formatDate(value)}</>
}
