import type { Startup, StartupJob } from './match.ts'
import { ago } from './text.ts'

/** What makes today a good day to write, and how many points each signal earns. */
export const NOW = { freshDays: 14, batchMonths: 18, smallTeam: 15, points: { freshRole: 4, internship: 3, batch: 3, smallTeam: 2 } }

const seasonStart = { winter: 0, spring: 3, summer: 5, fall: 8 } as const

/** "Winter 2026" starts in January 2026; anything else is unknown. */
export function batchStart(batch: string | null): number | null {
  const found = /^(winter|spring|summer|fall)\s+(\d{4})$/i.exec(batch?.trim() ?? '')
  return found ? Date.UTC(Number(found[2]), seasonStart[found[1].toLowerCase() as keyof typeof seasonStart], 1) : null
}

export type Signal = { text: string; points: number }

export function whyNow(startup: Startup, wantsInternship: boolean, fits: (job: StartupJob) => boolean, now: number): Signal[] {
  const out: Signal[] = []
  const age = (job: StartupJob) => (job.posted_at && !Number.isNaN(Date.parse(job.posted_at)) ? now - Date.parse(job.posted_at) : Infinity)
  const fresh = startup.startup_jobs.filter((job) => age(job) < NOW.freshDays * 86400e3 && age(job) > -86400e3 && fits(job)).sort((a, b) => age(a) - age(b))
  if (fresh.length) out.push({ text: `${fresh[0].title} was posted ${ago(fresh[0].posted_at, now)} and fits you${fresh.length > 1 ? `, with ${fresh.length - 1} more` : ''}`, points: NOW.points.freshRole })
  if (wantsInternship && startup.startup_jobs.some((job) => /intern/i.test(`${job.title} ${job.employment_type ?? ''}`))) out.push({ text: 'Has an internship open', points: NOW.points.internship })
  const start = batchStart(startup.batch)
  if (start !== null && now - start < NOW.batchMonths * 30.44 * 86400e3 && now - start > -90 * 86400e3) out.push({ text: `In Y Combinator’s ${startup.batch} batch, one of the newest`, points: NOW.points.batch })
  if (startup.team_size && startup.team_size <= NOW.smallTeam) out.push({ text: `Small team: ${startup.team_size} ${startup.team_size === 1 ? 'person' : 'people'}`, points: NOW.points.smallTeam })
  return out
}
