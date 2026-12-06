/** Text helpers shared by grounding, coverage and the fallback parser. */

const invisible = /[\u00ad\u200b-\u200f\u2028\u2029\u2060\ufeff]/g
const dashes = /[\u2010-\u2015\u2212]/g
const quotes = /[\u2018\u2019\u201a\u201b\u2032]/g
const doubleQuotes = /[\u201c\u201d\u201e\u201f\u2033]/g

// Control characters other than tab and newline. Postgres jsonb also rejects \u0000.
const controls = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g

/** Remove characters that can't be stored or shown: control codes and unpaired surrogate halves. */
export function safeText(value: string): string {
  const wellFormed = (value as { toWellFormed?: () => string }).toWellFormed?.() ?? value.replace(/[\ud800-\udfff]/g, '\ufffd')
  return wellFormed.replace(/\ufffd/g, '').replace(controls, '')
}

/** Readable cleanup: keeps punctuation and case, fixes the characters PDFs mangle. */
export function cleanText(value: string): string {
  return safeText(value)
    .normalize('NFKC')
    .replace(invisible, '')
    .replace(dashes, '-')
    .replace(quotes, "'")
    .replace(doubleQuotes, '"')
    .replace(/\r\n?/g, '\n')
    .replace(/[\t\f\v\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, ' ')
}

/** One-line cleanup for a single field value. */
export function cleanField(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const text = cleanText(value).replace(/\s+/g, ' ').replace(/^[\s\u2022\u25aa\u25cf\u25e6\u2023\u2219\u00b7*\-\u2013\u2014>]+/, '').trim()
  if (!text) return null
  return [...text].slice(0, max).join('').trim()
}

/** Lowercase letters and digits only. Used to compare text across line wraps, hyphenation and punctuation. */
export function squash(value: string): string {
  return cleanText(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

export function tokens(value: string): string[] {
  return cleanText(value).toLowerCase().match(/[\p{L}\p{N}]+/gu)?.filter((token) => token.length > 1) ?? []
}

/** Lines of the source text, cleaned, with blank lines removed. */
export function sourceLines(text: string): string[] {
  return cleanText(text).split('\n').map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean)
}

export function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>()
  return items.filter((item) => {
    const k = key(item)
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}
