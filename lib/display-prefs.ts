export const DATE_FORMATS = [
  { value: 'short', label: '23 Dec 2026' },
  { value: 'numeric', label: '23/12/2026' },
  { value: 'iso', label: '2026-12-23' },
] as const

export type DateFormat = (typeof DATE_FORMATS)[number]['value']

export const TIME_ZONES = [
  { value: 'Europe/London', label: 'London (UK)' },
  { value: 'Europe/Dublin', label: 'Dublin' },
  { value: 'Europe/Paris', label: 'Paris, Madrid, Berlin' },
  { value: 'Europe/Athens', label: 'Athens, Helsinki' },
  { value: 'Asia/Dubai', label: 'Dubai' },
  { value: 'Asia/Kolkata', label: 'India' },
  { value: 'Asia/Singapore', label: 'Singapore' },
  { value: 'Asia/Hong_Kong', label: 'Hong Kong' },
  { value: 'Australia/Sydney', label: 'Sydney' },
  { value: 'America/New_York', label: 'New York' },
  { value: 'America/Chicago', label: 'Chicago' },
  { value: 'America/Los_Angeles', label: 'Los Angeles' },
] as const

export type DisplayPrefs = { dateFormat: DateFormat; timeZone: string }

export const DEFAULT_DISPLAY_PREFS: DisplayPrefs = { dateFormat: 'short', timeZone: 'Europe/London' }

export function isDateFormat(value: unknown): value is DateFormat {
  return DATE_FORMATS.some((f) => f.value === value)
}

export function isTimeZone(value: unknown): value is string {
  return TIME_ZONES.some((z) => z.value === value)
}

export function toDisplayPrefs(row: { date_format?: string | null; time_zone?: string | null } | null | undefined): DisplayPrefs {
  return {
    dateFormat: isDateFormat(row?.date_format) ? row.date_format : DEFAULT_DISPLAY_PREFS.dateFormat,
    timeZone: isTimeZone(row?.time_zone) ? row.time_zone : DEFAULT_DISPLAY_PREFS.timeZone,
  }
}
