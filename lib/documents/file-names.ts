const MAX_NAME_LENGTH = 255

const normalise = (name: string) => name.normalize('NFC').trim().toLowerCase()

export function isSameFileName(a: string, b: string) {
  return normalise(a) === normalise(b)
}

/** "Report.docx" becomes "Report (2).docx", or the next number not already in use. */
export function nextAvailableName(name: string, existingNames: string[]) {
  const taken = new Set(existingNames.map(normalise))
  const dot = name.lastIndexOf('.')
  const stem = dot > 0 ? name.slice(0, dot) : name
  const extension = dot > 0 ? name.slice(dot) : ''
  for (let n = 2; ; n++) {
    const suffix = ` (${n})${extension}`
    const candidate = stem.slice(0, MAX_NAME_LENGTH - suffix.length) + suffix
    if (!taken.has(normalise(candidate))) return candidate
  }
}
