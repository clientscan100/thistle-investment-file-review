import { squash } from '@/lib/documents/verify'

/** Table cells, lines and "..." split a quote into parts. */
const QUOTE_BREAK = /\n|\||\.{3}|…/
/** Written by the document reader in place of empty or blacked-out cells, so never printed on the page. */
const PLACEHOLDER = /[([](?:blank|empty|redacted)[)\]]/gi
/** Parts of one quote must follow each other this closely, so words from unrelated places cannot be combined. */
const MAX_GAP = 1200
const MIN_QUOTE = 4

type Range = [start: number, end: number]

/** The quote as squashed parts, or an empty list when it is too short to prove anything. */
export function quoteParts(quote: string): string[] {
  const parts = quote.replace(PLACEHOLDER, '|').split(QUOTE_BREAK).map(squash).filter(Boolean)
  return parts.join('').length < MIN_QUOTE ? [] : parts
}

/** Where every part appears, in order and close together, in squashed text. Null when they do not. */
export function findParts(squashed: string, parts: string[]): Range[] | null {
  const [head, ...rest] = parts
  if (!head) return null
  for (let start = squashed.indexOf(head); start >= 0; start = squashed.indexOf(head, start + 1)) {
    const ranges: Range[] = [[start, start + head.length]]
    const complete = rest.every((part) => {
      const from = ranges[ranges.length - 1][1]
      const at = squashed.indexOf(part, from)
      if (at < 0 || at - from > MAX_GAP) return false
      ranges.push([at, at + part.length])
      return true
    })
    if (complete) return ranges
  }
  return null
}

/** Which pieces of a page (text runs or paragraphs) the quote covers. Empty when the quote is not there. */
export function piecesInQuote(pieces: string[], quote: string): Set<number> {
  const starts: number[] = []
  let squashed = ''
  for (const piece of pieces) {
    starts.push(squashed.length)
    squashed += squash(piece)
  }
  const ranges = findParts(squashed, quoteParts(quote)) ?? []
  const hit = new Set<number>()
  starts.forEach((start, i) => {
    const end = starts[i + 1] ?? squashed.length
    if (end > start && ranges.some(([a, b]) => start < b && end > a)) hit.add(i)
  })
  return hit
}
