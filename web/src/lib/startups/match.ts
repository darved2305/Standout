import type { Profile } from '@/lib/profile/model'
import { whyNow } from './now.ts'
import { indexFor, multiplier, rareNote, tieText, type Index, type Tie } from './rarity.ts'
import { norm } from './text.ts'

export { ago, norm } from './text.ts'

export type StartupJob = {
  id: string; title: string; role: string | null; employment_type: string | null; location: string | null; remote: boolean
  salary: string | null; equity: string | null; min_experience: string | null; skills: string[]; url: string; posted_at: string | null; source: string
}
export type StartupFounder = { id: string; full_name: string; title: string | null; bio: string | null; avatar_url: string | null; linkedin_url: string | null; twitter_url: string | null }
export type Startup = {
  id: string; slug: string; name: string; website: string | null; logo_url: string | null; one_liner: string | null; description: string | null
  industry: string | null; industries: string[]; tags: string[]; city: string | null; locations: string | null; team_size: number | null
  year_founded: number | null; batch: string | null; backers: string[]; stage: string | null; open_jobs: number; source_url: string | null
  linkedin_url: string | null; twitter_url: string | null; github_url: string | null; updated_at: string; details_synced_at: string | null
  startup_jobs: StartupJob[]; startup_founders: StartupFounder[]
}

const interestWords: Record<string, RegExp> = Object.assign(Object.create(null) as Record<string, RegExp>, {
  engineering: /\b(engineer|engineering|developer|sde|backend|frontend|full[- ]?stack|devops|sre|mobile|android|ios)\b/i,
  design: /\b(design|designer|ux|ui|visual|brand designer)\b/i,
  product: /\b(product manager|product management|pm|product owner|product)\b/i,
  data: /\b(data|machine learning|ml|ai|analyst|analytics|scientist|llm)\b/i,
  growth: /\b(marketing|growth|seo|content|community|social media|brand)\b/i,
  business: /\b(business|sales|account|partnerships|bd|finance|strategy|founder'?s office)\b/i,
  research: /\b(research|researcher|scientist)\b/i,
  operations: /\b(operations|ops|supply|logistics|program manager|chief of staff)\b/i,
})

/**
 * The score blends three parts, each worth 0 to 1 and each earning its full
 * value at `FULL` points. The weights are shown to the student as they are here.
 */
export const WEIGHTS = { share: 0.5, fit: 0.3, now: 0.2 }
export const FULL = { share: 8, fit: 20, now: 10 }
const ROLE_SKILL_POINTS = 4
const INDUSTRY_POINTS = 3

export type Reason = { text: string; note?: string }
export type Groups = { share: Reason[]; fit: Reason[]; now: Reason[] }
export type Match = { score: number; level: 'strong' | 'good' | 'explore'; reasons: string[]; groups: Groups; jobs: StartupJob[] }

export function matchLevel(score: number): Match['level'] {
  return score >= 30 ? 'strong' : score >= 12 ? 'good' : 'explore'
}

const part = (points: number, full: number) => Math.min(Math.max(points, 0) / full, 1)
const blend = (share: number, fit: number, now: number) => Math.round(100 * (WEIGHTS.share * part(share, FULL.share) + WEIGHTS.fit * part(fit, FULL.fit) + WEIGHTS.now * part(now, FULL.now)))

/**
 * A simple, explainable score in three parts. What the student shares with the
 * founders (rarer things count more), how well the open roles fit, and why now.
 * Every reason shown comes from a field we can point at. With a `founder`, the
 * shared things are that founder's; without one, they are the best founder's.
 * With no `index` nothing is shared and every skill counts the same.
 */
export function matchStartup(startup: Startup, profile: Profile | null, now = Date.now(), index: Index | null = null, founder?: StartupFounder): Match {
  const jobs = [...startup.startup_jobs]
  const resumeSkills = new Set((profile?.resume?.skills ?? []).flatMap((group) => group.items).map(norm).filter(Boolean))
  for (const project of profile?.resume?.projects ?? []) for (const tool of project.technologies) resumeSkills.add(norm(tool))
  resumeSkills.delete('')
  const inArea = (job: StartupJob) => (profile?.interests ?? []).some((interest) => interestWords[interest]?.test(`${job.title} ${job.role ?? ''}`))

  const groups: Groups = { share: [], fit: [], now: [] }
  const fitting = jobs.filter(inArea)
  let sharePoints = 0
  let fitPoints = 0

  const candidates = founder ? [founder] : startup.startup_founders
  const named = !founder
  let best: { who: StartupFounder; ties: Tie[]; points: number } | null = null
  for (const who of candidates) {
    const ties = index?.tiesOf.get(who.id) ?? []
    const points = ties.reduce((sum, tie) => sum + tie.points, 0)
    if (ties.length && (!best || points > best.points)) best = { who, ties, points }
  }
  if (best) {
    sharePoints += best.points
    for (const tie of best.ties.slice(0, 3)) groups.share.push({ text: tieText(tie, startup.name, named ? best.who.full_name : null), note: tie.kind === 'city' ? undefined : rareNote(tie.count, tie.total, 'founder') })
  }

  const words = norm(profile?.direction ?? '').split(' ').filter((word) => word.length > 3)
  const area = [startup.industry, ...startup.industries, ...startup.tags].find((label) => label && words.some((word) => norm(label).includes(word)))
  if (area) {
    sharePoints += INDUSTRY_POINTS
    groups.share.push({ text: `Works in ${area}, an area you named` })
  }

  if (fitting.length) {
    fitPoints += 4 + Math.min(fitting.length, 3)
    groups.fit.push({ text: `${fitting[0].title}${fitting.length > 1 ? `, and ${fitting.length - 1} more in your area` : ''}` })
  }
  const shared = [...new Set(jobs.flatMap((job) => job.skills).filter((skill) => resumeSkills.has(norm(skill))))]
  if (shared.length) {
    const weighed = shared.map((skill) => ({ skill, count: index?.asked.get(norm(skill)) ?? 0 })).sort((a, b) => a.count - b.count)
    fitPoints += Math.min(weighed.slice(0, 5).reduce((sum, { count }) => sum + ROLE_SKILL_POINTS * multiplier(count, index?.withRoles ?? 0), 0), 10)
    groups.fit.push({ text: `Skills you have: ${shared.slice(0, 3).join(', ')}`, note: index ? rareNote(weighed[0].count, index.withRoles, 'company', weighed[0].skill) : undefined })
  }
  const entry = jobs.find((job) => /\b(0|1)\+?\s*(years?|yrs?)\b|new grad|fresher|entry/i.test(`${job.min_experience ?? ''} ${job.title}`))
  if (entry && profile?.opportunities.includes('first_role')) { fitPoints += 3; groups.fit.push({ text: 'People early in their career' }) }
  if (jobs.length) fitPoints += 2

  const signals = whyNow(startup, !!profile?.opportunities.includes('internship'), (job) => inArea(job) || job.skills.some((skill) => resumeSkills.has(norm(skill))), now)
  groups.now.push(...signals.map(({ text }) => ({ text })))

  jobs.sort((a, b) => Number(fitting.includes(b)) - Number(fitting.includes(a)) || Date.parse(b.posted_at ?? '0') - Date.parse(a.posted_at ?? '0'))
  const score = blend(sharePoints, fitPoints, signals.reduce((sum, signal) => sum + signal.points, 0))
  return { score, level: matchLevel(score), reasons: [...groups.share, ...groups.fit, ...groups.now].map((reason) => reason.text), groups, jobs }
}

export type Filters = { query: string; hiringOnly: boolean; area: string }

const haystack = (s: Startup) => [s.name, s.one_liner, s.industry, s.city, s.locations, ...s.tags, ...s.industries, ...s.startup_jobs.map((j) => j.title)].join(' ').toLowerCase()

/** Filters, then ranks by fit; ties go to more open roles, then the name. */
export function rankStartups(startups: Startup[], profile: Profile | null, filters: Filters, now = Date.now()) {
  const terms = filters.query.toLowerCase().split(/\s+/).filter(Boolean)
  const index = indexFor(startups, profile)
  return startups
    .filter((s) => (!filters.hiringOnly || s.startup_jobs.length > 0)
      && (!filters.area || s.startup_jobs.some((job) => interestWords[filters.area]?.test(`${job.title} ${job.role ?? ''}`)))
      && terms.every((term) => haystack(s).includes(term)))
    .map((startup) => ({ startup, match: matchStartup(startup, profile, now, index) }))
    .sort((a, b) => b.match.score - a.match.score || b.startup.startup_jobs.length - a.startup.startup_jobs.length || a.startup.name.localeCompare(b.startup.name))
}
