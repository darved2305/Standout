import type { DateIssue, ResumeDate } from './schema.ts'
import { cleanField } from './text.ts'

const months: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10,
  nov: 11, november: 11, dec: 12, december: 12,
}
const seasons: Record<string, number> = { spring: 3, summer: 6, monsoon: 7, autumn: 9, fall: 9, winter: 12 }
const quarters: Record<string, number> = { q1: 1, q2: 4, q3: 7, q4: 10 }
const presentWords = /\b(present|current(ly)?|now|ongoing|till\s+date|to\s+date|today|continuing|pursuing)\b/i
const expectedWords = /\b(expected|exp\.?|anticipated|upcoming|graduating|incoming)\b/i

const EARLIEST_YEAR = 1950

function daysIn(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function expandYear(value: string): number {
  if (value.length === 4) return Number(value)
  const short = Number(value)
  // Two-digit years: '24 means 2024. Anything that would land more than ten years ahead is from the 1900s.
  const now = new Date().getUTCFullYear()
  return 2000 + short > now + 10 ? 1900 + short : 2000 + short
}

/**
 * Read a date written the way people write them on resumes. The original text
 * is always kept. When something is off (a 13th month, 30 February, the year
 * 2099) the date is kept with an `issue` instead of being dropped, so the
 * student sees it and can fix it.
 */
export function parseResumeDate(value: unknown, now = new Date()): ResumeDate | null {
  const text = cleanField(value, 60)
  if (!text) return null
  const lower = text.toLowerCase().replace(/[(),]/g, ' ').replace(/\s+/g, ' ').trim()
  const result = (year: number | null, month: number | null, issue: DateIssue | null, present = false): ResumeDate =>
    ({ text, year, month, present, issue })

  if (presentWords.test(lower) && !/\d{2}/.test(lower)) return result(null, null, null, true)

  let year: number | null = null
  let month: number | null = null
  let day: number | null = null
  let issue: DateIssue | null = null

  // 2024-06-15, 2024-06, 2024/06
  let match = lower.match(/\b(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?\b/)
  if (match) {
    year = Number(match[1]); month = Number(match[2]); day = match[3] ? Number(match[3]) : null
  }
  // 15/06/2024, 06/2024, 6-24 (day/month/year as used in India and the UK)
  if (year === null) {
    match = lower.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/)
    if (match) {
      day = Number(match[1]); month = Number(match[2]); year = expandYear(match[3])
      if (month > 12 && day <= 12) [day, month] = [month, day]
    }
  }
  if (year === null) {
    match = lower.match(/\b(\d{1,2})[-/.](\d{4}|\d{2})\b/)
    if (match) { month = Number(match[1]); year = expandYear(match[2]) }
  }
  // June 2024, Jun '24, 15 June 2024, June 15 2024, Jun24
  if (year === null) {
    match = lower.match(/\b(?:(\d{1,2})(?:st|nd|rd|th)?\s+)?([a-z]{3,9})\.?\s*(?:(\d{1,2})(?:st|nd|rd|th)?\s+)?'?(\d{4}|\d{2})\b/)
    if (match && (months[match[2]] || seasons[match[2]] || quarters[match[2]])) {
      month = months[match[2]] ?? seasons[match[2]] ?? quarters[match[2]]
      day = match[1] ? Number(match[1]) : match[3] ? Number(match[3]) : null
      year = expandYear(match[4])
    }
  }
  // Q3 2024
  if (year === null) {
    match = lower.match(/\b(q[1-4])\s*'?(\d{4}|\d{2})\b/)
    if (match) { month = quarters[match[1]]; year = expandYear(match[2]) }
  }
  // A bare year: 2024, '24, Class of 2026
  if (year === null) {
    match = lower.match(/(?:^|[^\d])'?(\d{4})(?!\d)/) ?? lower.match(/(?:^|\s)'(\d{2})\b/)
    if (match) year = expandYear(match[1])
  }
  // A month on its own ("June") has no year. Keep the text and flag it.
  if (year === null) {
    const monthOnly = lower.match(/\b([a-z]{3,9})\b/)
    const onlyMonth = monthOnly ? months[monthOnly[1]] ?? null : null
    return result(null, onlyMonth, 'unreadable')
  }

  if (month !== null && (month < 1 || month > 12)) {
    issue = 'invalid_month'
    month = null
  } else if (month !== null && day !== null && (day < 1 || day > daysIn(year, month))) {
    issue = 'invalid_day'
  }
  const latestYear = now.getUTCFullYear() + 10
  if (year < EARLIEST_YEAR || year > latestYear) issue ??= 'implausible_year'

  const expected = expectedWords.test(lower)
  const monthIndex = year * 12 + (month ?? 1)
  const nowIndex = now.getUTCFullYear() * 12 + now.getUTCMonth() + 1
  if (!issue && !expected && monthIndex > nowIndex + 1) issue = 'in_future'

  return result(year, month, issue)
}

function order(date: ResumeDate | null): number | null {
  if (!date || date.year === null) return null
  return date.year * 12 + (date.month ?? 1)
}

/** Split "Jun 2024 - Aug 2024" when a model puts a whole range in the start field. */
export function splitRange(start: unknown, end: unknown): [unknown, unknown] {
  if (typeof start !== 'string' || (typeof end === 'string' && end.trim())) return [start, end]
  const parts = start.split(/\s+(?:-|\u2013|\u2014|to|till|until)\s+|\s*[\u2013\u2014]\s*/i)
  return parts.length === 2 && parts[0].trim() && parts[1].trim() ? [parts[0], parts[1]] : [start, end]
}

/**
 * Read a start and end date together. Dates the person expects in the future
 * (an end date for a degree in progress) are allowed for the end of a range.
 */
export function parseSpan(startValue: unknown, endValue: unknown, now = new Date()) {
  const [rawStart, rawEnd] = splitRange(startValue, endValue)
  const start = parseResumeDate(rawStart, now)
  let end = parseResumeDate(rawEnd, now)
  if (end?.issue === 'in_future') end = { ...end, issue: null }
  const from = order(start)
  const to = order(end)
  if (end && !end.issue && from !== null && to !== null && to < from) end = { ...end, issue: 'end_before_start' }
  return { start, end }
}
