import type { Profile } from '@/lib/profile/model'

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

/** Lowercase, punctuation-free; "React.js", "ReactJS" and "react" all compare equal. */
export const norm = (value: string) => value.toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').trim().replace(/(\.js|js)$/, '').replace(/\.$/, '').trim()

export type Match = { score: number; level: 'strong' | 'good' | 'explore'; reasons: string[]; jobs: StartupJob[] }

export function matchLevel(score: number): Match['level'] {
  return score >= 10 ? 'strong' : score >= 5 ? 'good' : 'explore'
}

/**
 * A simple, explainable score. Every reason shown to the student comes from a
 * field we can point at: a role title, a skill on both sides, the job type,
 * or the industry the student named.
 */
export function matchStartup(startup: Startup, profile: Profile | null, now = Date.now()): Match {
  const reasons: string[] = []
  let score = 0
  const jobs = [...startup.startup_jobs]
  const resumeSkills = new Set((profile?.resume?.skills ?? []).flatMap((group) => group.items).map(norm).filter(Boolean))
  for (const project of profile?.resume?.projects ?? []) for (const tool of project.technologies) resumeSkills.add(norm(tool))
  resumeSkills.delete('')

  const fitting = jobs.filter((job) => (profile?.interests ?? []).some((interest) => interestWords[interest]?.test(`${job.title} ${job.role ?? ''}`)))
  if (fitting.length) {
    score += 4 + Math.min(fitting.length, 3)
    reasons.push(`Hiring ${fitting[0].title}${fitting.length > 1 ? ` and ${fitting.length - 1} more in your area` : ''}`)
  }

  const shared = [...new Set(jobs.flatMap((job) => job.skills).filter((skill) => resumeSkills.has(norm(skill))))]
  if (shared.length) {
    score += Math.min(shared.length, 5) * 2
    reasons.push(`Wants ${shared.slice(0, 3).join(', ')}, which is on your resume`)
  }

  const internship = jobs.find((job) => /intern/i.test(`${job.title} ${job.employment_type ?? ''}`))
  if (internship && profile?.opportunities.includes('internship')) { score += 5; reasons.push('Has an internship open') }
  const entry = jobs.find((job) => /\b(0|1)\+?\s*(years?|yrs?)\b|new grad|fresher|entry/i.test(`${job.min_experience ?? ''} ${job.title}`))
  if (entry && profile?.opportunities.includes('first_role')) { score += 3; reasons.push('Open to early-career hires') }

  const direction = norm(profile?.direction ?? '')
  const industryText = norm([startup.industry ?? '', ...startup.industries, ...startup.tags].join(' '))
  if (direction && direction.split(' ').some((word) => word.length > 3 && industryText.includes(word))) {
    score += 3
    reasons.push(`Works in ${startup.industry ?? 'the area you named'}`)
  }

  if (jobs.length) score += 2
  if (jobs.some((job) => job.posted_at && now - Date.parse(job.posted_at) < 30 * 86400e3)) score += 1
  jobs.sort((a, b) => Number(fitting.includes(b)) - Number(fitting.includes(a)) || Date.parse(b.posted_at ?? '0') - Date.parse(a.posted_at ?? '0'))
  return { score, level: matchLevel(score), reasons, jobs }
}

export type Filters = { query: string; hiringOnly: boolean; area: string }

const haystack = (s: Startup) => [s.name, s.one_liner, s.industry, s.city, s.locations, ...s.tags, ...s.industries, ...s.startup_jobs.map((j) => j.title)].join(' ').toLowerCase()

/** Filters, then ranks by fit; ties go to more open roles, then the name. */
export function rankStartups(startups: Startup[], profile: Profile | null, filters: Filters, now = Date.now()) {
  const terms = filters.query.toLowerCase().split(/\s+/).filter(Boolean)
  return startups
    .filter((s) => (!filters.hiringOnly || s.startup_jobs.length > 0)
      && (!filters.area || s.startup_jobs.some((job) => interestWords[filters.area]?.test(`${job.title} ${job.role ?? ''}`)))
      && terms.every((term) => haystack(s).includes(term)))
    .map((startup) => ({ startup, match: matchStartup(startup, profile, now) }))
    .sort((a, b) => b.match.score - a.match.score || b.startup.startup_jobs.length - a.startup.startup_jobs.length || a.startup.name.localeCompare(b.startup.name))
}

export function ago(iso: string | null, now = Date.now()): string {
  if (!iso || Number.isNaN(Date.parse(iso))) return ''
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} h ago`
  const days = Math.round(hours / 24)
  return days < 60 ? `${days} days ago` : `${Math.round(days / 30)} months ago`
}
