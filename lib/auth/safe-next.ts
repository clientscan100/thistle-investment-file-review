const PLACEHOLDER_ORIGIN = 'https://app.invalid'

/**
 * URL parsing resolves dot segments, so "/.//evil.example" comes out as
 * "//evil.example". The result must be checked again after parsing.
 */
function toSafePath(url: URL, fallback: string): string {
  if (url.pathname.startsWith('//') || url.pathname.includes('\\')) return fallback
  return `${url.pathname}${url.search}${url.hash}`
}

/**
 * Turns an untrusted `next` value into a same-site path, or `fallback`.
 *
 * Callers prefix the result with their own origin (`${origin}${next}`), so a
 * value like "@evil.example" would otherwise become a URL whose host is
 * evil.example. Browsers also treat "//host" and "/\host" as other sites.
 * A full URL is accepted only when `origin` is given and matches it.
 */
export function safeNextPath(
  raw: string | null | undefined,
  fallback = '/dashboard',
  origin?: string,
): string {
  const value = raw?.trim()
  if (!value) return fallback

  if (origin && /^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value)
      if (url.origin === new URL(origin).origin) return toSafePath(url, fallback)
    } catch {}
    return fallback
  }

  // eslint-disable-next-line no-control-regex
  if (!value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u001f]/.test(value)) {
    return fallback
  }

  try {
    const url = new URL(value, PLACEHOLDER_ORIGIN)
    if (url.origin !== PLACEHOLDER_ORIGIN) return fallback
    return toSafePath(url, fallback)
  } catch {
    return fallback
  }
}
