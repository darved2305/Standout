import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rankPeople } from '../src/lib/startups/people.ts'
import type { Startup, StartupFounder, StartupJob } from '../src/lib/startups/match.ts'

const job = (over: Partial<StartupJob> = {}): StartupJob => ({ id: 'j', title: 'Backend Engineer', role: null, employment_type: null, location: 'Pune', remote: false, salary: null, equity: null, min_experience: null, skills: [], url: 'https://example.com/j', posted_at: null, source: 'yc', ...over })
const founder = (id: string, full_name: string, bio: string | null = null): StartupFounder => ({ id, full_name, title: 'Founder', bio, avatar_url: null, linkedin_url: null, twitter_url: null })
const startup = (id: string, name: string, founders: StartupFounder[], jobs: StartupJob[] = [], over: Partial<Startup> = {}): Startup => ({
  id, slug: id, name, website: null, logo_url: null, one_liner: null, description: null, industry: 'Fintech', industries: [], tags: [], city: 'Delhi', locations: null, team_size: 5, year_founded: 2022,
  batch: null, backers: [], stage: null, open_jobs: jobs.length, source_url: null, linkedin_url: null, twitter_url: null, github_url: null, updated_at: '2026-12-06T00:00:00Z', details_synced_at: null,
  startup_jobs: jobs, startup_founders: founders, ...over,
})
const profile = {
  display_name: 'Riya Sharma', interests: ['engineering'], opportunities: ['internship'], direction: '',
  resume: { basics: { location: 'Pune' }, education: [{ institution: 'Vishwakarma Institute of Technology' }], experience: [{ organization: 'Zerodha' }], projects: [], activities: [], achievements: [], skills: [{ items: ['Go'] }] },
} as never

test('a founder who shares a school or employer outranks a better-fitting company with no tie', () => {
  const list = [
    startup('a', 'FitCo', [founder('f1', 'Ravi Kumar', 'Ex-Google engineer.')], [job(), job({ id: 'k' })]),
    startup('b', 'TieCo', [founder('f2', 'Asha Rao', 'Studied at Vishwakarma Institute of Technology and worked at Zerodha.')], []),
  ]
  const ranked = rankPeople(list, profile)
  assert.deepEqual(ranked.map((r) => r.founder.full_name), ['Asha Rao', 'Ravi Kumar'])
  assert.deepEqual(ranked[0].match.groups.share.map((r) => r.text), ['You both have Vishwakarma Institute of Technology in your background', 'You both have Zerodha in your background'])
  assert.ok(ranked[0].match.reasons.length > 0)
})

test('every founder appears once, with no profile or no bio, and without inventing ties', () => {
  const list = [startup('a', 'A', [founder('f1', 'One Person'), founder('f2', 'Two Person', null)]), startup('b', 'B', [])]
  const ranked = rankPeople(list, null)
  assert.equal(ranked.length, 2)
  assert.ok(ranked.every((r) => r.match.groups.share.length === 0))
})

test('same city counts as a tie, and the role’s skills are left to the company fit', () => {
  const list = [startup('a', 'PuneCo', [founder('f1', 'Local Founder')], [job({ skills: ['Go'] })], { city: 'Pune' })]
  const [r] = rankPeople(list, profile)
  assert.deepEqual(r.match.groups.share.map((reason) => reason.text), ['You are in Pune, where PuneCo is based'])
  assert.ok(r.match.groups.fit.some((reason) => /Go/.test(reason.text)), 'the shared skill shows up through the company fit')
})

test('search narrows by name, company or city; hostile text matches nothing and does not throw', () => {
  const list = [startup('a', 'Alpha', [founder('f1', 'Asha Rao')]), startup('b', 'Beta', [founder('f2', 'Ben Dover')], [], { city: 'Mumbai' })]
  assert.deepEqual(rankPeople(list, null, 'mumbai').map((r) => r.founder.full_name), ['Ben Dover'])
  assert.deepEqual(rankPeople(list, null, 'asha alpha').map((r) => r.founder.full_name), ['Asha Rao'])
  for (const q of ['(.*[', '<script>', '\\', 'toString']) assert.deepEqual(rankPeople(list, null, q), [])
})

test('ranking is stable for equal scores and does not change its input', () => {
  const list = [startup('a', 'A', [founder('f1', 'Zed Zane'), founder('f2', 'Amy Ames')])]
  assert.deepEqual(rankPeople(list, null).map((r) => r.founder.full_name), ['Amy Ames', 'Zed Zane'])
  assert.deepEqual(list[0].startup_founders.map((f) => f.full_name), ['Zed Zane', 'Amy Ames'])
})

test('two founders at one company are ranked on their own ties, not the company’s best', () => {
  const list = [startup('a', 'Duo', [founder('f1', 'Plain Person', 'Likes cricket.'), founder('f2', 'Tied Person', 'Ex-Zerodha.')])]
  const ranked = rankPeople(list, profile)
  assert.deepEqual(ranked.map((r) => r.founder.full_name), ['Tied Person', 'Plain Person'])
  assert.equal(ranked[1].match.groups.share.length, 0)
  assert.ok(ranked[0].score > ranked[1].score)
})
