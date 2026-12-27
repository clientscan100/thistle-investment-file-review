import { DEFAULT_DISPLAY_PREFS, type DateFormat, type DisplayPrefs } from '@/lib/display-prefs'

const DATE_OPTIONS: Record<DateFormat, { locale: string; options: Intl.DateTimeFormatOptions }> = {
  short: { locale: 'en-GB', options: { day: 'numeric', month: 'short', year: 'numeric' } },
  numeric: { locale: 'en-GB', options: { day: '2-digit', month: '2-digit', year: 'numeric' } },
  iso: { locale: 'sv-SE', options: { day: '2-digit', month: '2-digit', year: 'numeric' } },
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function dateFormatter(dateFormat: DateFormat, timeZone: string) {
  const key = `${dateFormat}|${timeZone}`
  let formatter = formatters.get(key)
  if (!formatter) {
    const { locale, options } = DATE_OPTIONS[dateFormat]
    formatter = new Intl.DateTimeFormat(locale, { ...options, timeZone })
    formatters.set(key, formatter)
  }
  return formatter
}

function timeFormatter(timeZone: string) {
  const key = `time|${timeZone}`
  let formatter = formatters.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone })
    formatters.set(key, formatter)
  }
  return formatter
}

export function formatDate(value: string | null | undefined, prefs: DisplayPrefs = DEFAULT_DISPLAY_PREFS) {
  if (!value) return '—'
  // A date with no time is a calendar day, not a moment, so it must not shift with the time zone.
  const dateOnly = value.length === 10
  const d = new Date(dateOnly ? `${value}T12:00:00Z` : value)
  if (Number.isNaN(d.getTime())) return '—'
  return dateFormatter(prefs.dateFormat, dateOnly ? 'UTC' : prefs.timeZone).format(d)
}

export function formatDateTime(value: string | null | undefined, prefs: DisplayPrefs = DEFAULT_DISPLAY_PREFS) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return `${dateFormatter(prefs.dateFormat, prefs.timeZone).format(d)}, ${timeFormatter(prefs.timeZone).format(d)}`
}

/** formatDate and formatDateTime with the signed-in person's display preferences already applied. */
export function makeFormatters(prefs: DisplayPrefs) {
  return {
    formatDate: (value: string | null | undefined) => formatDate(value, prefs),
    formatDateTime: (value: string | null | undefined) => formatDateTime(value, prefs),
  }
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
