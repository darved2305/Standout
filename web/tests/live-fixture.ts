import { readFileSync } from 'node:fs'
import type { Startup } from '../src/lib/startups/match.ts'

type Saved = {
  name: string; industry: string | null; city: string | null; batch: string | null; team_size: number | null; backers: string[]
  jobs: { title: string; employment_type: string | null; skills: string[]; posted_at: string | null }[]
  founders: { title: string | null; bio: string | null }[]
}

/** When the saved sample was taken from the live database. */
export const SAVED_AT = Date.parse('2026-12-07T07:00:00Z')

/** 100 real Indian startups and their founders (names and links removed), as the app loads them. */
export function savedStartups(copies = 1): Startup[] {
  const saved = JSON.parse(readFileSync(new URL('./fixtures/live-startups.json', import.meta.url), 'utf8')) as Saved[]
  return Array.from({ length: copies }, (_, copy) => saved.map((s, i): Startup => {
    const id = `${copy}-${i}`
    return {
      id, slug: id, name: s.name, website: null, logo_url: null, one_liner: null, description: null, industry: s.industry, industries: [], tags: [], city: s.city, locations: null,
      team_size: s.team_size, year_founded: null, batch: s.batch, backers: s.backers, stage: null, open_jobs: s.jobs.length, source_url: null, linkedin_url: null, twitter_url: null,
      github_url: null, updated_at: '2026-12-07T00:00:00Z', details_synced_at: null,
      startup_jobs: s.jobs.map((job, j) => ({ id: `${id}-j${j}`, title: job.title, role: null, employment_type: job.employment_type, location: null, remote: false, salary: null, equity: null, min_experience: null, skills: job.skills, url: 'https://example.com/job', posted_at: job.posted_at, source: 'yc' })),
      startup_founders: s.founders.map((f, k) => ({ id: `${id}-f${k}`, full_name: `Founder ${i}-${k}`, title: f.title, bio: f.bio, avatar_url: null, linkedin_url: null, twitter_url: null })),
    }
  })).flat()
}
