import type { Profile } from '@/lib/profile/model'
import { matchStartup, type Match, type Startup, type StartupFounder } from './match.ts'
import { indexFor } from './rarity.ts'

export type RankedPerson = { founder: StartupFounder; startup: Startup; match: Match; score: number }

/**
 * Founders ranked by the same three parts as companies: what the student shares
 * with this founder (found in their own bio, rarer things counting more), how
 * well the company's open roles fit, and why now.
 */
export function rankPeople(startups: Startup[], profile: Profile | null, query = '', now = Date.now()): RankedPerson[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  const index = indexFor(startups, profile)
  const out: RankedPerson[] = []
  for (const startup of startups) {
    for (const founder of startup.startup_founders) {
      const text = `${founder.full_name} ${founder.title ?? ''} ${startup.name} ${startup.industry ?? ''} ${startup.city ?? ''}`.toLowerCase()
      if (!terms.every((term) => text.includes(term))) continue
      const match = matchStartup(startup, profile, now, index, founder)
      out.push({ founder, startup, match, score: match.score })
    }
  }
  return out.sort((a, b) => b.score - a.score || a.founder.full_name.localeCompare(b.founder.full_name))
}
