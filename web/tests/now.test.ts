import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Startup, StartupJob } from '../src/lib/startups/match.ts'
import { batchStart, NOW, whyNow } from '../src/lib/startups/now.ts'
import { SAVED_AT, savedStartups } from './live-fixture.ts'

const day = 86400e3
const at = (daysAgo: number) => new Date(SAVED_AT - daysAgo * day).toISOString()
const job = (over: Partial<StartupJob> = {}): StartupJob => ({ id: 'j', title: 'Backend Engineer', role: null, employment_type: null, location: null, remote: false, salary: null, equity: null, min_experience: null, skills: [], url: 'u', posted_at: null, source: 'yc', ...over })
const company = (over: Partial<Startup> = {}): Startup => ({ ...savedStartups()[0], batch: null, team_size: null, startup_jobs: [], ...over })
const always = () => true
const never = () => false
const texts = (signals: { text: string }[]) => signals.map((s) => s.text)

test('a fitting role posted in the last 14 days is a reason, an older or unfitting one is not', () => {
  const fresh = whyNow(company({ startup_jobs: [job({ posted_at: at(3) })] }), false, always, SAVED_AT)
  assert.deepEqual(texts(fresh), ['Backend Engineer was posted 3 days ago and fits you'])
  assert.equal(fresh[0].points, NOW.points.freshRole)
  assert.deepEqual(whyNow(company({ startup_jobs: [job({ posted_at: at(NOW.freshDays + 1) })] }), false, always, SAVED_AT), [])
  assert.deepEqual(whyNow(company({ startup_jobs: [job({ posted_at: at(2) })] }), false, never, SAVED_AT), [])
  assert.equal(whyNow(company({ startup_jobs: [job({ posted_at: at(NOW.freshDays - 1) })] }), false, always, SAVED_AT).length, 1)
})

test('the newest fitting role is named and the rest are counted', () => {
  const jobs = [job({ id: 'a', title: 'Old Role', posted_at: at(10) }), job({ id: 'b', title: 'New Role', posted_at: at(1) }), job({ id: 'c', title: 'Other', posted_at: at(5) })]
  assert.deepEqual(texts(whyNow(company({ startup_jobs: jobs }), false, always, SAVED_AT)), ['New Role was posted 24 h ago and fits you, with 2 more'])
})

test('missing, broken and future post dates never count', () => {
  for (const posted_at of [null, '', 'not a date', new Date(SAVED_AT + 30 * day).toISOString()]) {
    assert.deepEqual(whyNow(company({ startup_jobs: [job({ posted_at })] }), false, always, SAVED_AT), [])
  }
})

test('an internship counts only for a student who wants one', () => {
  const s = company({ startup_jobs: [job({ title: 'Software Engineer Intern' }), job({ employment_type: 'Internship' })] })
  assert.deepEqual(texts(whyNow(s, true, never, SAVED_AT)), ['Has an internship open'])
  assert.deepEqual(whyNow(s, false, never, SAVED_AT), [])
})

test('batch names become start dates, and only a recent batch is a reason', () => {
  assert.equal(batchStart('Winter 2026'), Date.UTC(2026, 0, 1))
  assert.equal(batchStart(' summer 2025 '), Date.UTC(2025, 5, 1))
  for (const bad of [null, '', 'W26', 'Winter', 'Autumn 2026', '2026']) assert.equal(batchStart(bad), null)
  assert.deepEqual(texts(whyNow(company({ batch: 'Winter 2026' }), false, never, SAVED_AT)), ['In Y Combinator’s Winter 2026 batch, one of the newest'])
  assert.deepEqual(whyNow(company({ batch: 'Winter 2025' }), false, never, SAVED_AT), [])
  assert.deepEqual(whyNow(company({ batch: 'Summer 2021' }), false, never, SAVED_AT), [])
  assert.equal(whyNow(company({ batch: 'Summer 2027' }), false, never, SAVED_AT).length, 0, 'a batch far in the future is data noise')
})

test('an early team is at most 15 people', () => {
  assert.deepEqual(texts(whyNow(company({ team_size: 15 }), false, never, SAVED_AT)), ['Small team: 15 people'])
  assert.deepEqual(texts(whyNow(company({ team_size: 1 }), false, never, SAVED_AT)), ['Small team: 1 person'])
  for (const team_size of [16, 200, 0, null]) assert.deepEqual(whyNow(company({ team_size }), false, never, SAVED_AT), [])
})

test('on real companies, every signal can be traced to a field', () => {
  for (const s of savedStartups()) {
    for (const signal of whyNow(s, true, always, SAVED_AT)) {
      if (signal.text.startsWith('Small team')) assert.ok(s.team_size && s.team_size <= NOW.smallTeam)
      else if (signal.text.startsWith('In Y Combinator')) assert.ok(s.batch && signal.text.includes(s.batch))
      else if (signal.text.startsWith('Has an internship')) assert.ok(s.startup_jobs.some((j) => /intern/i.test(`${j.title} ${j.employment_type ?? ''}`)))
      else assert.ok(s.startup_jobs.some((j) => signal.text.startsWith(j.title) && Date.parse(j.posted_at ?? '') > SAVED_AT - NOW.freshDays * day))
    }
  }
  assert.ok(savedStartups().some((s) => whyNow(s, true, always, SAVED_AT).length > 0))
})
