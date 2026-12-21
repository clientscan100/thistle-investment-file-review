export const SSO_ERROR_MESSAGES = {
  not_enabled:
    "Microsoft sign-in isn't switched on for your organisation yet. Sign in with your email and password, or ask your administrator.",
  wrong_tenant:
    "That Microsoft account isn't from your organisation's Microsoft tenant. Use your work account, or ask your administrator.",
  unverified_email:
    "Microsoft didn't confirm that your organisation owns this email address, so we couldn't sign you in. Please contact your IT team.",
  access_removed:
    'Your access to this workspace has been removed or suspended. Please contact your administrator.',
  unavailable: "We couldn't complete Microsoft sign-in. Please try again.",
} as const

export type SsoErrorCode = keyof typeof SSO_ERROR_MESSAGES

export function ssoErrorMessage(code: string | null | undefined): string | null {
  if (!code) return null
  return code in SSO_ERROR_MESSAGES ? SSO_ERROR_MESSAGES[code as SsoErrorCode] : SSO_ERROR_MESSAGES.unavailable
}
