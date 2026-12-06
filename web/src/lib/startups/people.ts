import type { Profile } from '@/lib/profile/model'
import { buildFacts, type Context } from '../../../../supabase/functions/_shared/outreach/compose.ts'
import { matchStartup, type Match, type Startup, type StartupFounder } from './match.ts'

export type RankedPerson = { founder: StartupFounder; startup: Startup; match: Match; ties: string[]; reasons: string[]; score: number }

/**
 * Founders ranked by what they share with the student. A shared school,
 * employer or city is found in the founder's own bio and the student's resume;
 * the fit of the company's open roles adds to it. Each reason can be pointed at.
 */
export function rankPeople(startups: Startup[], profile: Profile | null, query = ''): RankedPerson[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  const out: RankedPerson[] = []
  for (const startup of startups) {
    const match = matchStartup(startup, profile)
    const job = match.jobs[0] ?? null
    for (const founder of startup.startup_founders) {
      const text = `${founder.full_name} ${founder.title ?? ''} ${startup.name} ${startup.industry ?? ''} ${startup.city ?? ''}`.toLowerCase()
      if (!terms.every((term) => text.includes(term))) continue
      const context: Context = {
        resume: profile?.resume ?? null, display_name: profile?.display_name ?? '', direction: profile?.direction ?? '',
        founder: { full_name: founder.full_name, title: founder.title, bio: founder.bio },
        startup: { name: startup.name, one_liner: startup.one_liner, industry: startup.industry, city: startup.city, batch: startup.batch },
        job: job ? { title: job.title, skills: job.skills, url: job.url } : null,
      }
      // Ties about the role's skills belong to the company's fit, which is already counted below.
      const ties = buildFacts(context).filter((fact) => fact.side === 'tie' && !/ role asks for /.test(fact.text)).map((fact) => fact.text.replace(`You and ${founder.full_name} both have `, 'You both have '))
      const reasons = [...ties, ...match.reasons].slice(0, 4)
      out.push({ founder, startup, match, ties, reasons, score: ties.length * 6 + match.score })
    }
  }
  return out.sort((a, b) => b.score - a.score || a.founder.full_name.localeCompare(b.founder.full_name))
}
