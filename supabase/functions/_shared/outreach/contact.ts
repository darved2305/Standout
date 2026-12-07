/**
 * Rules for who may be written to. The numbers (how many students, how many
 * days) live in the contact_limits table and arrive with every state row; the
 * only literals here are wording and the list of shared mail providers.
 */

export type ContactState = {
  founder_id: string; suppressed: boolean; students: number; max_students: number; window_days: number
  mine: boolean; opens_at: string | null; others: number
}

export type ContactStatus =
  | { kind: 'open'; used: number; max: number; days: number }
  | { kind: 'opted_out' }
  | { kind: 'full'; opensAt: Date | null; max: number; days: number; others: number }

export function contactStatus(state: ContactState): ContactStatus {
  if (state.suppressed) return { kind: 'opted_out' }
  if (!state.mine && state.students >= state.max_students) {
    return { kind: 'full', opensAt: state.opens_at ? new Date(state.opens_at) : null, max: state.max_students, days: state.window_days, others: state.others }
  }
  return { kind: 'open', used: state.students, max: state.max_students, days: state.window_days }
}

const words = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten']

function dayMonth(date: Date, now: Date): string {
  const sameYear = date.getUTCFullYear() === now.getUTCFullYear()
  return new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }), timeZone: 'Asia/Kolkata' }).format(date)
}

/** The plain sentence that replaces the write and send controls. */
export function contactMessage(status: Exclude<ContactStatus, { kind: 'open' }>, company?: string | null, now = new Date()): string {
  if (status.kind === 'opted_out') return 'This founder asked not to be contacted.'
  const who = `${words[status.max] ?? status.max} students have already written to this founder in the last ${status.days} days.`
  const when = status.opensAt ? `Try again after ${dayMonth(status.opensAt, now)}` : 'Try again later'
  return `${who} ${when}${company && status.others > 0 ? `, or write to another founder at ${company}` : ''}.`
}

/** A quiet count for founders who can still be written to. */
export const spotsText = (status: Extract<ContactStatus, { kind: 'open' }>): string | null =>
  status.used > 0 ? `${status.used} of ${status.max} spots used in the last ${status.days} days` : null

/* Opt-out ------------------------------------------------------------------ */

const ADDRESS = /^[a-z0-9][a-z0-9._%-]{0,63}@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/

/**
 * One address, lower-cased, without a "+tag" so every alias of it is covered.
 * Returns null for anything that is not a single plain address.
 */
export function normaliseEmail(raw: string): string | null {
  const value = raw.normalize('NFKC').trim().toLowerCase().replace(/^mailto:/, '').replace(/^<(.*)>$/, '$1')
  const at = value.lastIndexOf('@')
  if (at < 1 || value.length > 254 || /\s/.test(value)) return null
  const address = `${value.slice(0, at).split('+')[0]}${value.slice(at)}`
  return ADDRESS.test(address) ? address : null
}

export const domainOf = (address: string): string => address.slice(address.lastIndexOf('@') + 1)

const SHARED_PROVIDERS = new Set([
  'gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.in', 'yahoo.co.in', 'ymail.com', 'rocketmail.com', 'outlook.com', 'outlook.in', 'hotmail.com', 'live.com', 'msn.com',
  'icloud.com', 'me.com', 'aol.com', 'proton.me', 'protonmail.com', 'pm.me', 'rediffmail.com', 'rediff.com', 'zoho.com', 'zohomail.in', 'gmx.com', 'mail.com', 'yandex.com',
  'hey.com', 'fastmail.com', 'tutanota.com', 'tuta.io', 'in.com',
])

/** A domain that belongs to many people (a mail provider or a public suffix like co.in) can't be opted out as a whole. */
export const isSharedDomain = (domain: string): boolean => SHARED_PROVIDERS.has(domain) || /^(co|com|org|net|gov|ac|edu|res|nic)\.[a-z]{2}$/.test(domain)

export type Suppression = { kind: 'email' | 'domain'; value: string }

/** What to add for a request: the address, and its domain when asked and when the domain is the company's own. */
export function suppressionsFor(address: string, wholeDomain: boolean): Suppression[] {
  const domain = domainOf(address)
  return [{ kind: 'email', value: address }, ...(wholeDomain && !isSharedDomain(domain) ? [{ kind: 'domain' as const, value: domain }] : [])]
}
