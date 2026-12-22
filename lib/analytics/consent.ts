export const GTM_ID = 'GTM-PV8WJRMW'

export const CONSENT_COOKIE = 'filetrace_consent'
export const CONSENT_SETTINGS_EVENT = 'filetrace:cookie-settings'

const CONSENT_MAX_AGE_SECONDS = 60 * 60 * 24 * 180

export type Consent = 'accepted' | 'rejected'

/**
 * Pages Google may measure. Everything behind sign-in is left out on purpose: those pages carry client names in
 * their titles and web addresses, which must never reach a third party. Add a public page here to measure it.
 */
const MEASURED_ROUTES = ['/']

export function isMeasuredRoute(pathname: string) {
  return MEASURED_ROUTES.includes(pathname)
}

export function readConsent(): Consent | null {
  const match = document.cookie.split('; ').find((part) => part.startsWith(`${CONSENT_COOKIE}=`))
  const value = match?.slice(CONSENT_COOKIE.length + 1)
  return value === 'accepted' || value === 'rejected' ? value : null
}

export function saveConsent(value: Consent) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  document.cookie = `${CONSENT_COOKIE}=${value}; Path=/; Max-Age=${CONSENT_MAX_AGE_SECONDS}; SameSite=Lax${secure}`
}

/** Removes the cookies Google sets, on this host and on the parent domain, when someone withdraws consent. */
export function clearAnalyticsCookies() {
  const names = document.cookie
    .split('; ')
    .map((part) => part.split('=')[0])
    .filter((name) => /^(_ga|_gid|_gat|_gcl)/.test(name))
  const hostParts = window.location.hostname.split('.')
  const domains = ['', window.location.hostname]
  if (hostParts.length > 2) domains.push(`.${hostParts.slice(-2).join('.')}`)
  for (const name of names) {
    for (const domain of domains) {
      const scope = domain ? `; Domain=${domain}` : ''
      document.cookie = `${name}=; Path=/; Max-Age=0${scope}`
    }
  }
}
