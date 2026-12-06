import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ago, matchStartup, norm, rankStartups, type Startup, type StartupJob } from '../src/lib/startups/match.ts'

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

test('a role in the student’s area, a shared skill and an open internship each add a reason', () => {
  const s = startup({ startup_jobs: [job({ title: 'Software Engineer Intern', skills: ['react', 'Go'], posted_at: '2026-12-01T00:00:00Z' })] })
  const m = matchStartup(s, profile(), NOW)
  assert.deepEqual(m.reasons, ['Hiring Software Engineer Intern', 'Wants react, which is on your resume', 'Has an internship open'])
  assert.equal(m.level, 'strong')
})

test('skill names compare across spellings, and empty entries never match each other', () => {
  assert.equal(norm('React.js'), norm('ReactJS'))
  assert.equal(norm('Node.js'), norm('node'))
  const s = startup({ startup_jobs: [job({ title: 'Cook', skills: ['', ' ', '--'] })] })
  assert.deepEqual(matchStartup(s, profile(), NOW).reasons, [])
})

test('a company with no roles still ranks, with no invented reasons', () => {
  const m = matchStartup(startup(), profile(), NOW)
  assert.deepEqual(m.reasons, [])
  assert.equal(m.score, 0)
  assert.equal(m.level, 'explore')
})

test('a student with no profile does not crash matching', () => {
  const m = matchStartup(startup({ startup_jobs: [job()] }), null, NOW)
  assert.equal(m.score, 2)
  assert.deepEqual(m.reasons, [])
})

test('the industry the student named is matched only on real words', () => {
  const s = startup({ industry: 'Healthcare', tags: ['Telemedicine'] })
  assert.deepEqual(matchStartup(s, profile({ direction: 'healthcare startups' }), NOW).reasons, ['Works in Healthcare'])
  assert.deepEqual(matchStartup(s, profile({ direction: 'an' }), NOW).reasons, [])
  assert.deepEqual(matchStartup(s, profile({ direction: '!!!' }), NOW).reasons, [])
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
