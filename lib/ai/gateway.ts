import type { GatewayProviderOptions } from '@ai-sdk/gateway'

/**
 * Shared AI Gateway configuration.
 *
 * Every model call in the app routes through here so that the data-residency
 * posture is defined in exactly one place. Do not inline `providerOptions.gateway`
 * at a call site — a call site that misses this object silently falls back to
 * the Gateway's `global` default and routes client data to any region.
 *
 * Compliance context: transcripts, client documents and suitability prompts
 * contain client personal data and (incidentally) special category health data.
 * The sub-processor register and DPA describe where that data is processed, so
 * the settings here are the technical control behind those statements.
 */

/** The single model used for every generation in the app. */
export const AI_MODEL = 'anthropic/claude-sonnet-5.6'

/**
 * Region pinned for provider-side inference and at-rest storage.
 *
 * `eu` (not `uk`) is deliberate: the Gateway only supports `us` and `eu`, so a
 * UK region is not available. UK->EEA transfers are covered by UK adequacy
 * regulations, so an EU-pinned flow needs no IDTA or Transfer Risk Assessment,
 * whereas a US-pinned flow would.
 *
 * NOTE: this pins where the *provider* runs inference and stores data. It does
 * not pin where the request terminates before the Gateway forwards it, so
 * "inference and provider-side storage in the EU" is the accurate claim —
 * not "data never leaves the EU".
 */
const INFERENCE_GEO_REGION = 'eu' as const

/**
 * Zero Data Retention is a Pro/Enterprise-only Gateway feature, and this
 * project is currently on a Hobby plan. Enabling it there risks failing every
 * generation, so it is opt-in via env and defaults to off.
 *
 * Set `AI_GATEWAY_ZDR=true` once the team is on Pro (or enable ZDR team-wide in
 * the AI Gateway dashboard, which applies as an OR with this flag).
 */
const ZERO_DATA_RETENTION = process.env.AI_GATEWAY_ZDR === 'true'

/**
 * Spread into every `providerOptions` block, alongside any provider-specific
 * (`anthropic`) options that call site needs.
 *
 * `disallowPromptTraining` is free on all plans and restricts routing to
 * providers contractually barred from training on prompts — this is the
 * technical control behind the no-training warranty in the DPA.
 */
export const GATEWAY_OPTIONS = {
  inferenceRegion: {
    scope: 'zone',
    geoRegion: INFERENCE_GEO_REGION,
  },
  disallowPromptTraining: true,
  ...(ZERO_DATA_RETENTION ? { zeroDataRetention: true as const } : {}),
} satisfies GatewayProviderOptions

/** The region we asked for, for comparison against what actually served. */
export const EXPECTED_INFERENCE_REGION: string = INFERENCE_GEO_REGION

/**
 * Message shown to the user when the Gateway cannot honour the residency
 * constraints. The Gateway fails closed (HTTP 400) rather than silently
 * routing out of region, so this is a "temporarily unavailable" state, not a
 * bug the user can work around.
 */
export const RESIDENCY_ERROR_MESSAGE =
  'AI features are temporarily unavailable because no EU-based AI provider could be reached. ' +
  'Your data was not sent outside the EU. Please try again shortly.'

/**
 * True when an error is the Gateway refusing to route because our residency /
 * retention constraints could not be satisfied.
 *
 * Covers `invalid_request_error` (region unavailable) and
 * `no_providers_available` (no provider satisfying ZDR / no-training), both of
 * which surface as HTTP 400.
 */
export function isResidencyRoutingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false

  const candidate = error as {
    statusCode?: unknown
    status?: unknown
    type?: unknown
    message?: unknown
    responseBody?: unknown
    cause?: unknown
  }

  const status =
    typeof candidate.statusCode === 'number'
      ? candidate.statusCode
      : typeof candidate.status === 'number'
        ? candidate.status
        : undefined

  const haystack = [
    typeof candidate.type === 'string' ? candidate.type : '',
    typeof candidate.message === 'string' ? candidate.message : '',
    typeof candidate.responseBody === 'string' ? candidate.responseBody : '',
  ]
    .join(' ')
    .toLowerCase()

  const mentionsResidency =
    haystack.includes('no_providers_available') ||
    haystack.includes('inferenceregion') ||
    haystack.includes('inference region') ||
    haystack.includes('zdr') ||
    haystack.includes('zero data retention') ||
    haystack.includes('disallow prompt training') ||
    (haystack.includes('invalid_request_error') && haystack.includes('region'))

  if (mentionsResidency && (status === undefined || status === 400)) return true

  // AI SDK wraps provider errors, so check one level down.
  if (candidate.cause) return isResidencyRoutingError(candidate.cause)

  return false
}

/**
 * Reads the region that actually served a request out of the Gateway's routing
 * metadata and logs it, so residency can be evidenced on audit rather than
 * assumed.
 *
 * `inferenceEndpoint` is `null` when no region was pinned, which would mean the
 * request ran under the `global` default — logged as an error because it
 * indicates a call site missing `GATEWAY_OPTIONS`.
 *
 * Defensive throughout: `providerMetadata` is loosely typed JSON, and a logging
 * helper must never be the thing that breaks a generation.
 */
export function logResolvedInferenceRegion(
  providerMetadata: unknown,
  context: string,
): void {
  try {
    const gateway = (providerMetadata as Record<string, unknown> | undefined)?.[
      'gateway'
    ] as Record<string, unknown> | undefined
    const routing = gateway?.['routing'] as Record<string, unknown> | undefined

    if (!routing) {
      console.warn(`[v0] residency: no gateway routing metadata for ${context}`)
      return
    }

    const attempts = Array.isArray(routing['modelAttempts'])
      ? (routing['modelAttempts'] as Array<Record<string, unknown>>)
      : []

    const endpoints = attempts
      .flatMap((attempt) =>
        Array.isArray(attempt['providerAttempts'])
          ? (attempt['providerAttempts'] as Array<Record<string, unknown>>)
          : [],
      )
      .map(
        (attempt) =>
          attempt['inferenceEndpoint'] as Record<string, unknown> | null,
      )

    const regions = endpoints.map((endpoint) =>
      endpoint && typeof endpoint['geoRegion'] === 'string'
        ? (endpoint['geoRegion'] as string)
        : null,
    )

    const finalProvider =
      typeof routing['finalProvider'] === 'string'
        ? routing['finalProvider']
        : 'unknown'

    const served = regions.at(-1) ?? null

    if (served === null) {
      console.error(
        `[v0] residency: ${context} ran with NO pinned region (global default) via ${finalProvider} — GATEWAY_OPTIONS is probably missing at this call site`,
      )
      return
    }

    if (served !== EXPECTED_INFERENCE_REGION) {
      console.error(
        `[v0] residency: ${context} expected region "${EXPECTED_INFERENCE_REGION}" but was served from "${served}" via ${finalProvider}`,
      )
      return
    }

    console.log(
      `[v0] residency: ${context} served from "${served}" via ${finalProvider}`,
    )
  } catch (error) {
    console.warn(
      `[v0] residency: could not read routing metadata for ${context}:`,
      error,
    )
  }
}
