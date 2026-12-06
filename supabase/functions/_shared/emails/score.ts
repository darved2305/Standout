import type { Rcpt } from './smtp.ts'

export type EmailStatus = 'verified' | 'likely' | 'risky' | 'unknown' | 'invalid'

export type Evidence = {
  /** The domain has no mail servers. */
  noMx: boolean
  /** The company published this exact address, and it belongs to this founder. */
  published: boolean
  /** The company published another personal address that follows this same pattern. */
  patternCorroborated: boolean
  /** Result of asking the mail server about this address; null if it was never asked. */
  rcpt: Rcpt | null
  /** The server accepted a random address, so acceptance proves nothing. */
  catchAll: boolean
}

export type Verdict = { status: EmailStatus; confidence: number; method: 'published' | 'smtp' | 'pattern' | 'dns' }

/** The rules from the send policy: only evidence the server or the company gave us raises confidence. */
export function judge(e: Evidence): Verdict {
  if (e.noMx) return { status: 'invalid', confidence: 0, method: 'dns' }
  if (e.published) return { status: 'verified', confidence: 0.97, method: 'published' }
  if (e.rcpt === 'rejected' && !e.catchAll) return { status: 'invalid', confidence: 0, method: 'smtp' }
  if (e.rcpt === 'accepted' && !e.catchAll) return { status: 'verified', confidence: e.patternCorroborated ? 0.95 : 0.9, method: 'smtp' }
  if (e.catchAll) return e.patternCorroborated
    ? { status: 'likely', confidence: 0.75, method: 'pattern' }
    : { status: 'risky', confidence: 0.5, method: 'pattern' }
  // The server was never asked, refused to say, or asked us to retry.
  return e.patternCorroborated
    ? { status: 'likely', confidence: 0.7, method: 'pattern' }
    : { status: 'unknown', confidence: 0.3, method: 'pattern' }
}

const rank: Record<EmailStatus, number> = { verified: 4, likely: 3, risky: 2, unknown: 1, invalid: 0 }

/** The best of several candidate verdicts for one founder. Ties keep the earlier (more likely) pattern. */
export function best<T extends { verdict: Verdict }>(items: T[]): T | null {
  let top: T | null = null
  for (const item of items) {
    if (!top || rank[item.verdict.status] > rank[top.verdict.status]
      || (rank[item.verdict.status] === rank[top.verdict.status] && item.verdict.confidence > top.verdict.confidence)) top = item
  }
  return top
}

/** May a draft go to this address? Mirrors the send policy. */
export function sendPolicy(status: EmailStatus): 'allowed' | 'confirm' | 'blocked' {
  return status === 'verified' || status === 'likely' ? 'allowed' : status === 'risky' ? 'confirm' : 'blocked'
}
