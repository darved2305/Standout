import type { PersonName } from './names.ts'

/**
 * Local parts to try, most likely first. The order follows the published
 * shares for startup founders: first@ leads by a wide margin, then first.last@.
 * A pattern learned from an address the company published itself goes first.
 */
export const patternIds = ['first', 'first.last', 'flast', 'firstlast', 'first_last', 'f.last', 'firstl', 'last', 'lastf', 'first-last'] as const
export type PatternId = (typeof patternIds)[number]

export function applyPattern(id: PatternId, name: PersonName): string | null {
  const { first, last } = name
  const out = (() => {
    switch (id) {
      case 'first': return first
      case 'first.last': return last && `${first}.${last}`
      case 'flast': return last && `${first[0]}${last}`
      case 'firstlast': return last && `${first}${last}`
      case 'first_last': return last && `${first}_${last}`
      case 'f.last': return last && `${first[0]}.${last}`
      case 'firstl': return last && `${first}${last[0]}`
      case 'last': return last
      case 'lastf': return last && `${last}${first[0]}`
      case 'first-last': return last && `${first}-${last}`
    }
  })()
  return out && /^[a-z0-9][a-z0-9._-]{0,63}$/.test(out) ? out : null
}

export function candidates(name: PersonName, learned: PatternId | null = null, limit = 4): { pattern: PatternId; local: string }[] {
  const order = learned ? [learned, ...patternIds.filter((id) => id !== learned)] : [...patternIds]
  const seen = new Set<string>()
  const out: { pattern: PatternId; local: string }[] = []
  for (const pattern of order) {
    const local = applyPattern(pattern, name)
    if (local && !seen.has(local)) { seen.add(local); out.push({ pattern, local }) }
    if (out.length === limit) break
  }
  return out
}

/** Which pattern produces this local part for this person, if any. */
export function patternOf(local: string, name: PersonName): PatternId | null {
  return patternIds.find((id) => applyPattern(id, name) === local.toLowerCase()) ?? null
}

const roleLocals = new Set(['info', 'hello', 'hi', 'hey', 'contact', 'support', 'help', 'careers', 'career', 'jobs', 'job', 'team', 'hr', 'people', 'sales', 'press', 'media', 'admin', 'office', 'mail', 'enquiry', 'enquiries', 'inquiries', 'founders', 'partnerships', 'billing', 'legal', 'privacy', 'security', 'noreply', 'no-reply', 'care', 'feedback', 'marketing', 'talent', 'recruiting', 'recruitment', 'business', 'hiring', 'growth', 'ops'])
export const isRoleAddress = (local: string) => roleLocals.has(local.toLowerCase())
