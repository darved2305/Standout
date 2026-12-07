import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ago, FULL, matchLevel, matchStartup, norm, rankStartups, WEIGHTS, type Startup, type StartupJob } from '../src/lib/startups/match.ts'
import { buildIndex } from '../src/lib/startups/rarity.ts'

const NOW = Date.parse('2026-12-06T12:00:00Z')
const job = (over: Partial<StartupJob> = {}): StartupJob => ({
  id: 'j', title: 'Backend Engineer', role: null, employment_type: null, location: 'Bengaluru', remote: false, salary: null, equity: null,
  min_experience: null, skills: [], url: 'https://example.com/j', posted_at: null, source: 'yc', ...over,
})
const startup = (over: Partial<Startup> = {}): Startup => ({
  id: 's', slug: 's', name: 'Acme', website: null, logo_url: null, one_liner: null, description: null, industry: 'Fintech', industries: [], tags: [],
  city: 'Bengaluru', locations: null, team_size: 10, year_founded: 2022, batch: null, backers: [], stage: null, open_jobs: 0, source_url: null, linkedin_url: null,
  twitter_url: null, github_url: null, updated_at: '2026-12-06T00:00:00Z', details_synced_at: null, startup_jobs: [], startup_founders: [], ...over,
})
const profile = (over: Record<string, unknown> = {}) => ({
  interests: ['engineering'], opportunities: ['internship'], direction: '', resume: {
    skills: [{ items: ['React.js', 'TypeScript', ''] }], projects: [{ technologies: ['Postgres', ''] }],
  }, ...over,
}) as never

test('a role in the student’s area, a shared skill and an open internship each add a reason, in their own group', () => {
  const s = startup({ startup_jobs: [job({ title: 'Software Engineer Intern', skills: ['react', 'Go'], posted_at: '2026-12-01T00:00:00Z' })] })
  const m = matchStartup(s, profile(), NOW)
  assert.deepEqual(m.groups.fit.map((r) => r.text), ['Software Engineer Intern', 'Skills you have: react'])
  assert.deepEqual(m.groups.now.map((r) => r.text), ['Software Engineer Intern was posted 6 days ago and fits you', 'Has an internship open', 'Small team: 10 people'])
  assert.deepEqual(m.groups.share, [])
  assert.equal(m.reasons.length, 5)
  assert.equal(m.level, 'strong')
})

test('the weights add up to one and the score is their blend', () => {
  assert.equal(Math.round((WEIGHTS.share + WEIGHTS.fit + WEIGHTS.now) * 1000), 1000)
  const full = startup({ industry: 'Healthcare', startup_jobs: [job({ title: 'Software Engineer Intern', skills: ['react', 'Python', 'Go', 'TypeScript', 'Postgres', 'SQL'], posted_at: '2026-12-05T00:00:00Z', min_experience: '0-1 years' })], batch: 'Winter 2026' })
  const m = matchStartup(full, profile({ opportunities: ['internship', 'first_role'], direction: 'healthcare' }), NOW)
  assert.ok(m.score <= 100 && m.score >= Math.round(100 * (WEIGHTS.fit + WEIGHTS.now) * 0.9), `a full fit and a good day is near the top of what a company with no tie can earn, got ${m.score}`)
  assert.ok(FULL.share > 0 && FULL.fit > 0 && FULL.now > 0)
})

test('levels are cut at the blended score', () => {
  assert.deepEqual([0, 11, 12, 29, 30, 100].map(matchLevel), ['explore', 'explore', 'good', 'good', 'strong', 'strong'])
})

test('skill names compare across spellings, and empty entries never match each other', () => {
  assert.equal(norm('React.js'), norm('ReactJS'))
  assert.equal(norm('Node.js'), norm('node'))
  const s = startup({ startup_jobs: [job({ title: 'Cook', skills: ['', ' ', '--'] })] })
  assert.deepEqual(matchStartup(s, profile({ interests: [] }), NOW).groups.fit, [])
})

test('a company with no roles still ranks, with no invented reasons', () => {
  const m = matchStartup(startup({ team_size: null }), profile(), NOW)
  assert.deepEqual(m.reasons, [])
  assert.equal(m.score, 0)
  assert.equal(m.level, 'explore')
})

test('a student with no profile does not crash matching', () => {
  const m = matchStartup(startup({ startup_jobs: [job()], team_size: null }), null, NOW)
  assert.equal(m.score, Math.round(100 * WEIGHTS.fit * 2 / FULL.fit))
  assert.deepEqual(m.reasons, [])
})

test('the industry the student named is matched only on real words', () => {
  const s = startup({ industry: 'Healthcare', tags: ['Telemedicine'] })
  assert.deepEqual(matchStartup(s, profile({ direction: 'healthcare startups' }), NOW).groups.share, [{ text: 'Works in Healthcare, an area you named' }])
  assert.deepEqual(matchStartup(s, profile({ direction: 'tel' }), NOW).groups.share, [], 'three letters is too short to mean anything')
  assert.deepEqual(matchStartup(s, profile({ direction: 'telemedicine' }), NOW).groups.share, [{ text: 'Works in Telemedicine, an area you named' }], 'the tag that matched is the one named')
  assert.deepEqual(matchStartup(s, profile({ direction: 'an' }), NOW).groups.share, [])
  assert.deepEqual(matchStartup(s, profile({ direction: '!!!' }), NOW).groups.share, [])
})

test('shared things from the founders add to the score and are listed first', () => {
  const founder = { id: 'f1', full_name: 'Asha Rao', title: null, bio: 'Ex-Zerodha engineer.', avatar_url: null, linkedin_url: null, twitter_url: null }
  const s = startup({ startup_founders: [founder] })
  const student = profile({ resume: { basics: { location: null }, education: [], experience: [{ organization: 'Zerodha' }], activities: [], projects: [], achievements: [], skills: [], interests: [] } })
  const index = buildIndex([s], student)
  const withTie = matchStartup(s, student, NOW, index)
  assert.deepEqual(withTie.groups.share.map((r) => r.text), ['You and Asha Rao both have Zerodha in your background'])
  assert.equal(withTie.reasons[0], 'You and Asha Rao both have Zerodha in your background')
  assert.ok(withTie.score > matchStartup(s, student, NOW).score, 'without the index nothing is shared')
  assert.deepEqual(matchStartup(s, student, NOW, index, founder).groups.share.map((r) => r.text), ['You both have Zerodha in your background'])
  assert.equal(matchStartup(s, student, NOW, index, { ...founder, id: 'someone-else' }).groups.share.length, 0)
})

test('jobs in the student’s area sort first, then newest', () => {
  const s = startup({ startup_jobs: [job({ id: 'a', title: 'Sales Lead', posted_at: '2026-12-05T00:00:00Z' }), job({ id: 'b', title: 'Backend Engineer', posted_at: '2026-10-01T00:00:00Z' })] })
  assert.deepEqual(matchStartup(s, profile(), NOW).jobs.map((j) => j.id), ['b', 'a'])
})

test('filters: search terms, hiring only and area; hostile search text is harmless', () => {
  const list = [
    startup({ id: '1', name: 'Zeta', startup_jobs: [job({ id: 'x', title: 'Designer' })] }),
    startup({ id: '2', name: 'Alpha', one_liner: 'C++ tooling' }),
    startup({ id: '3', name: 'Beta', startup_jobs: [job({ id: 'y' })] }),
  ]
  const none = { query: '', hiringOnly: false, area: '' }
  assert.equal(rankStartups(list, null, none, NOW).length, 3)
  assert.deepEqual(rankStartups(list, null, { ...none, hiringOnly: true }, NOW).map((r) => r.startup.name), ['Beta', 'Zeta'])
  assert.deepEqual(rankStartups(list, null, { ...none, area: 'design' }, NOW).map((r) => r.startup.name), ['Zeta'])
  assert.deepEqual(rankStartups(list, null, { ...none, query: 'c++ tool' }, NOW).map((r) => r.startup.name), ['Alpha'])
  for (const query of ['(', '[', '.*', '\\', '$^', '<script>']) assert.deepEqual(rankStartups(list, null, { ...none, query }, NOW), [])
  assert.deepEqual(rankStartups(list, null, { ...none, area: 'toString' }, NOW), [])
})

test('ranking is by fit, then open roles, then name, and does not reorder its input', () => {
  const a = startup({ id: 'a', name: 'B Co', startup_jobs: [job()] })
  const b = startup({ id: 'b', name: 'A Co', startup_jobs: [job()] })
  const c = startup({ id: 'c', name: 'C Co', startup_jobs: [job(), job({ id: 'k2' })] })
  const input = [a, b, c]
  const ranked = rankStartups(input, null, { query: '', hiringOnly: false, area: '' }, NOW).map((r) => r.startup.id)
  assert.deepEqual(ranked, ['c', 'b', 'a'])
  assert.deepEqual(input.map((s) => s.id), ['a', 'b', 'c'])
})

test('relative times are safe on bad input', () => {
  assert.equal(ago(null, NOW), '')
  assert.equal(ago('not a date', NOW), '')
  assert.equal(ago('2026-12-06T12:30:00Z', NOW), 'just now')
  assert.equal(ago('2026-12-06T11:15:00Z', NOW), '45 min ago')
  assert.equal(ago('2026-12-04T13:00:00Z', NOW), '47 h ago')
  assert.equal(ago('2026-12-04T12:00:00Z', NOW), '2 days ago')
  assert.equal(ago('2026-10-01T12:00:00Z', NOW), '2 months ago')
})
