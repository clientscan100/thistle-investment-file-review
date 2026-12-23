/**
 * Postgres rejects the null character, and jsonb also rejects unpaired surrogates, in both cases with
 * "unsupported Unicode escape sequence". PDF text layers can contain either (for example tick-box glyphs),
 * so text is cleaned before it is saved, or the whole result is lost.
 */
const UNSTORABLE = /\u0000|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g

export function storableText(text: string): string {
  return text.replace(UNSTORABLE, '')
}

/** Cleans every string inside a JSON-like value, keeping its shape. */
export function storableValue<T>(value: T): T {
  if (typeof value === 'string') return storableText(value) as T
  if (Array.isArray(value)) return value.map((item) => storableValue(item)) as T
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, storableValue(item)])) as T
  }
  return value
}
