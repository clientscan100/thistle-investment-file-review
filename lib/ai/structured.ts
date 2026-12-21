import { z } from 'zod'

/**
 * Tolerates double-encoded structured output from the model.
 *
 * ## The problem
 *
 * When a schema's top level is a single property holding a large array, Claude
 * sometimes emits the *entire* JSON object as a string into that property
 * instead of as structured data:
 *
 *   expected: { "tasks": [ { ... }, { ... } ] }
 *   actual:   { "tasks": "{\"tasks\":[{ ... },{ ... }]}" }
 *
 * The inner payload is complete and valid — only the encoding is wrong.
 *
 * ## Why it started failing
 *
 * This is a long-standing model quirk, but it was masked. Anthropic's own API
 * supports native structured output, so `Output.object()` used a JSON response
 * format and never hit the bug. Pinning inference to the EU changed which
 * providers can serve the request: Anthropic direct does not offer an EU
 * region, so traffic routes via AWS Bedrock or Google Vertex, where the same
 * call is translated into tool-calling — and tool-calling is where the model
 * stringifies. So the bug is not caused by the EU pin, it is *exposed* by it,
 * and it reproduces on Anthropic direct too when tool-calling is forced.
 *
 * ## Why unwrap rather than parse loosely
 *
 * This only reverses a known transport-level encoding mistake, then validates
 * against the real schema unchanged. Genuinely malformed data (wrong types,
 * missing fields, hallucinated shapes) still fails validation exactly as
 * before — this is not a permissive fallback.
 */

/**
 * Reverses the stringification above.
 *
 * Only rewrites a property when the parsed string is an object whose single
 * relevant key matches the property being unwrapped, or when the parsed value
 * is an array. Anything else is passed through untouched so that legitimate
 * string fields containing JSON-ish text are never mangled.
 */
function unwrapDoubleEncoded(value: unknown): unknown {
  // Whole payload returned as a JSON string.
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return value
    try {
      return JSON.parse(trimmed)
    } catch {
      return value
    }
  }

  if (!value || typeof value !== 'object' || Array.isArray(value)) return value

  const source = value as Record<string, unknown>
  const result: Record<string, unknown> = {}

  for (const [key, entry] of Object.entries(source)) {
    if (typeof entry !== 'string') {
      result[key] = entry
      continue
    }

    const trimmed = entry.trim()
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
      result[key] = entry
      continue
    }

    try {
      const parsed = JSON.parse(trimmed) as unknown

      if (Array.isArray(parsed)) {
        // The property should have held an array and did, just encoded.
        result[key] = parsed
      } else if (
        parsed &&
        typeof parsed === 'object' &&
        key in (parsed as Record<string, unknown>)
      ) {
        // The classic case: the whole object was stringified into one of its
        // own properties. Take the correspondingly-named inner value.
        result[key] = (parsed as Record<string, unknown>)[key]
      } else {
        result[key] = parsed
      }
    } catch {
      // Not valid JSON after all — leave the original string alone.
      result[key] = entry
    }
  }

  return result
}

/**
 * Wraps a schema so it accepts either correctly structured output or the
 * double-encoded variant described above, while still validating strictly.
 *
 * Use for every `Output.object({ schema })` call in the app:
 *
 *   output: Output.object({ schema: tolerantObject(MySchema) })
 */
export function tolerantObject<T extends z.ZodTypeAny>(schema: T) {
  return z.preprocess(unwrapDoubleEncoded, schema)
}

/** Exported for unit testing the unwrap logic directly. */
export { unwrapDoubleEncoded }
