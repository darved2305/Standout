import type { LinkKind } from './schema.ts'
import { cleanText } from './text.ts'

const emailPattern = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,24}/gi
const urlPattern = /\b(?:https?:\/\/|www\.)[^\s<>"'()|]+|\b(?:[a-z0-9-]+\.)+(?:com|in|io|dev|me|org|net|co|ai|app|xyz|tech|page|site|so)\/[^\s<>"'()|]*/gi
// Phone numbers: optional country code, 7 to 15 digits with spaces, dots, dashes or brackets between groups.
const phonePattern = /(?:\+\d{1,3}[\s.-]?)?(?:\(\d{1,5}\)[\s.-]?)?\d(?:[\s.-]?\d){6,13}/g

export function findEmails(text: string): string[] {
  return [...new Set((cleanText(text).match(emailPattern) ?? []).map((email) => email.toLowerCase()))]
}

export function isEmail(value: string): boolean {
  return new RegExp(`^${emailPattern.source}$`, 'i').test(value)
}

export function findPhones(text: string): string[] {
  const found: string[] = []
  for (const match of cleanText(text).matchAll(phonePattern)) {
    const raw = match[0].trim()
    const digits = raw.replace(/\D/g, '')
    // Years and date ranges ("2019 2023", "06/2024") are not phone numbers.
    if (digits.length < 8 || digits.length > 15) continue
    if (/^(19|20)\d{2}\D+(19|20)\d{2}$/.test(raw)) continue
    if (!found.includes(raw)) found.push(raw)
  }
  return found
}

/** Normalise an Indian or international number to E.164 when the digits allow it. */
export function normalizePhone(value: string): string | null {
  const digits = value.replace(/\D/g, '')
  if (value.trim().startsWith('+')) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `+91${digits}`
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.slice(2))) return `+${digits}`
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]/.test(digits.slice(1))) return `+91${digits.slice(1)}`
  return digits.length >= 8 && digits.length <= 15 ? digits : null
}

export function findUrls(text: string): string[] {
  const urls = (cleanText(text).match(urlPattern) ?? []).map((url) => url.replace(/[.,;:!?)\]}]+$/, ''))
  return [...new Set(urls)]
}

/** A canonical https URL, or null when the value is not a web address. */
export function normalizeUrl(value: string): string | null {
  const trimmed = cleanText(value).trim().replace(/[.,;:!?)\]}]+$/, '')
  if (!trimmed || /\s/.test(trimmed) || trimmed.includes('@') && !trimmed.includes('/')) return null
  if (/^(mailto|tel|javascript|data|file):/i.test(trimmed)) return null
  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.')) return null
    url.protocol = 'https:'
    url.hash = ''
    return url.href.replace(/\/$/, '')
  } catch {
    return null
  }
}

/** Compare URLs without protocol, "www." or a trailing slash. */
export function urlKey(value: string): string {
  return value.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '')
}

const hosts: [RegExp, LinkKind][] = [
  [/(^|\.)linkedin\.com$/, 'linkedin'],
  [/(^|\.)github\.com$/, 'github'],
  [/(^|\.)gitlab\.com$/, 'gitlab'],
  [/(^|\.)leetcode\.(com|cn)$/, 'leetcode'],
  [/(^|\.)codeforces\.com$/, 'codeforces'],
  [/(^|\.)codechef\.com$/, 'codechef'],
  [/(^|\.)hackerrank\.com$/, 'hackerrank'],
  [/(^|\.)kaggle\.com$/, 'kaggle'],
  [/(^|\.)behance\.net$/, 'behance'],
  [/(^|\.)dribbble\.com$/, 'dribbble'],
  [/(^|\.)medium\.com$/, 'medium'],
  [/(^|\.)(x|twitter)\.com$/, 'x'],
  [/^scholar\.google\./, 'scholar'],
]

export function linkKind(url: string): LinkKind {
  try {
    const host = new URL(url).hostname.toLowerCase()
    for (const [pattern, kind] of hosts) if (pattern.test(host)) return kind
    return /github\.io$|vercel\.app$|netlify\.app$|pages\.dev$/.test(host) ? 'portfolio' : 'other'
  } catch {
    return 'other'
  }
}
