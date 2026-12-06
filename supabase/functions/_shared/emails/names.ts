/**
 * Turns a founder's display name into the pieces an email address is built from.
 * Returns null when no usable Latin name remains (for example a name written
 * only in Devanagari): those founders are left for manual lookup, not guessed.
 */

const honorifics = new Set(['dr', 'mr', 'mrs', 'ms', 'miss', 'prof', 'professor', 'shri', 'sri', 'smt', 'er', 'ca', 'cs', 'late'])
const suffixes = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'phd', 'mba', 'md'])

export type PersonName = { first: string; last: string | null }

export function parseName(full: string): PersonName | null {
  if (typeof full !== 'string') return null
  const cleaned = full
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\([^)]*\)|"[^"]*"/g, ' ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z\s.-]/g, ' ')
  const tokens = cleaned.split(/[\s.]+/)
    .map((token) => token.replace(/^-+|-+$/g, ''))
    .filter((token) => token && !honorifics.has(token) && !suffixes.has(token))
  // Single letters are initials ("R. Karthik"); email addresses almost never use them.
  const words = tokens.filter((token) => token.replace(/-/g, '').length > 1).map((token) => token.replace(/-/g, ''))
  if (words.length === 0) return null
  return { first: words[0], last: words.length > 1 ? words[words.length - 1] : null }
}
