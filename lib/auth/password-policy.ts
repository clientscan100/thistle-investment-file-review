export const PASSWORD_MIN_LENGTH = 12
/** bcrypt, which Supabase uses, ignores everything past 72 bytes. */
export const PASSWORD_MAX_BYTES = 72

export type PasswordContext = { email?: string | null; name?: string | null }
export type PasswordRule = { id: string; label: string; met: boolean }

const COMMON = new Set([
  'password', 'passw0rd', 'passphrase', 'letmein', 'welcome', 'welcome1', 'qwerty', 'qwertyuiop', 'qwertyuiopasdfghjkl',
  'abc', 'abcdef', 'abcdefgh', 'iloveyou', 'admin', 'administrator', 'login', 'master', 'monkey', 'dragon', 'football',
  'baseball', 'sunshine', 'princess', 'shadow', 'superman', 'trustno', 'changeme', 'secret', 'hello', 'freedom',
  'whatever', 'summer', 'winter', 'spring', 'autumn', 'london', 'liverpool', 'arsenal', 'chelsea', 'manchester',
  'filetrace', 'thistle', 'thistleconsulting', 'takenote', 'mattioli', 'mattioliwoods', 'test', 'testing', 'guest',
  'user', 'default', 'asdfgh', 'asdfghjkl', 'zxcvbn', 'zxcvbnm', 'qazwsx', 'pass', 'pass word',
])

/** Undoes common look-alike swaps (p@ssw0rd) and keeps letters only. */
function unswap(value: string) {
  return value
    .replace(/[@4]/g, 'a')
    .replace(/[3]/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/[0]/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/[7]/g, 't')
    .replace(/[^a-z]/g, '')
}

function isCommon(password: string) {
  const lowered = password.toLowerCase()
  // Digits and symbols tacked on at either end ("Password123!") are stripped before swapping look-alikes,
  // otherwise the digits would turn into letters and hide the word.
  const trimmed = lowered.replace(/^[^a-z]+|[^a-z]+$/g, '')
  const plain = lowered.replace(/[^a-z0-9]/g, '')
  return COMMON.has(plain) || COMMON.has(unswap(trimmed)) || COMMON.has(unswap(lowered))
}

function personalParts({ email, name }: PasswordContext) {
  const parts = new Set<string>()
  const local = (email ?? '').split('@')[0]?.toLowerCase().replace(/[^a-z0-9]/g, '') ?? ''
  if (local.length >= 4) parts.add(local)
  for (const word of (name ?? '').toLowerCase().split(/[^a-z]+/)) {
    if (word.length >= 4) parts.add(word)
  }
  return [...parts]
}

function containsPersonal(password: string, context: PasswordContext) {
  const lowered = password.toLowerCase().replace(/[^a-z0-9]/g, '')
  return personalParts(context).some((part) => lowered.includes(part))
}

function byteLength(value: string) {
  return new TextEncoder().encode(value).length
}

/** The rules shown to the user as a checklist. Nothing counts as met for an empty password. */
export function evaluatePassword(password: string, context: PasswordContext = {}): PasswordRule[] {
  const filled = password.length > 0
  return [
    { id: 'length', label: `At least ${PASSWORD_MIN_LENGTH} characters`, met: password.length >= PASSWORD_MIN_LENGTH },
    { id: 'lower', label: 'A lowercase letter', met: /[a-z]/.test(password) },
    { id: 'upper', label: 'An uppercase letter', met: /[A-Z]/.test(password) },
    { id: 'number', label: 'A number', met: /[0-9]/.test(password) },
    { id: 'common', label: 'Not a common password', met: filled && !isCommon(password) },
    { id: 'personal', label: 'Does not contain your name or email', met: filled && !containsPersonal(password, context) },
  ]
}

/** Returns a sentence describing the first rule that is not met, or null when the password is acceptable. */
export function passwordProblem(password: string, context: PasswordContext = {}): string | null {
  if (byteLength(password) > PASSWORD_MAX_BYTES) return `Use no more than ${PASSWORD_MAX_BYTES} characters.`
  const unmet = evaluatePassword(password, context).find((rule) => !rule.met)
  if (!unmet) return null
  switch (unmet.id) {
    case 'length':
      return `Use at least ${PASSWORD_MIN_LENGTH} characters.`
    case 'lower':
      return 'Include a lowercase letter.'
    case 'upper':
      return 'Include an uppercase letter.'
    case 'number':
      return 'Include a number.'
    case 'common':
      return 'That password is too common. Choose something less guessable.'
    default:
      return 'Do not use your name or email address in your password.'
  }
}
