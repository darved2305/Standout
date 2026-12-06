/** Reading SMTP replies for the RCPT check. Nothing here sends mail: the check stops before DATA. */

export type Rcpt = 'accepted' | 'rejected' | 'blocked' | 'temporary'

/** The last reply in a (possibly multi-line) response: its code and text. */
export function parseReply(raw: string): { code: number; text: string } | null {
  const lines = raw.split(/\r?\n/).filter(Boolean)
  for (let i = lines.length - 1; i >= 0; i--) {
    const match = lines[i].match(/^(\d{3})(?:[ -](.*))?$/)
    if (match && (match[0].length === 3 || lines[i][3] === ' ')) return { code: Number(match[1]), text: match[2] ?? '' }
  }
  return null
}

const policyWords = /spamhaus|blocklist|blacklist|block list|\bpbl\b|\bsbl\b|reputation|rdns|reverse dns|ptr record|not authorized|not authorised|access denied|policy|relay|denied|banned|too many|rate limit|temporarily|try again|greylist|graylist|service unavailable|spam/i
const unknownUser = /user unknown|unknown user|no such user|does not exist|doesn.t exist|not exist|recipient (address )?rejected|invalid (recipient|mailbox|address)|mailbox (unavailable|not found|does not exist)|no mailbox|undeliverable|unrouteable|not found|nosuchuser|account (disabled|not found)|address rejected/i

/**
 * What a reply to RCPT TO says about the mailbox.
 * Policy and blocklist refusals say nothing about the mailbox, so they count
 * as "blocked", never as "rejected".
 */
export function classifyRcpt(code: number, text: string): Rcpt {
  if (code === 250 || code === 251) return 'accepted'
  if (code >= 400 && code < 500) return 'temporary'
  if (code === 550 || code === 551 || code === 553 || code === 511) {
    if (unknownUser.test(text) && !/policy|spam|block|reputation|relay/i.test(text)) return 'rejected'
    if (policyWords.test(text)) return 'blocked'
    return 'rejected'
  }
  return 'blocked'
}
