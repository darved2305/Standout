import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addProfileLine, handleProblem, reservedHandles, suggestHandle } from './handle.ts'
import { buildJsonLd, buildPublicProfile, publicSections, type PublicInput } from './public.ts'
import { emptyResume, type Resume, type ResumeDate } from '../resume/schema.ts'

const date = (text: string, year: number, month: number | null = null, issue: ResumeDate['issue'] = null): ResumeDate => ({ text, year, month, present: false, issue })

function resume(): Resume {
  const r = emptyResume()
  r.basics = {
    name: 'Riya Sharma', headline: 'Backend developer', email: 'riya.private@example.com', phone: '+91 98765 43210', location: '12 Rose Lane, Pune', summary: 'Private summary',
    links: [
      { id: 'l1', label: 'GitHub', url: 'https://github.com/riya', kind: 'github' },
      { id: 'l2', label: null, url: 'javascript:alert(1)', kind: 'other' },
    ],
  }
  r.education = [{ id: 'e1', institution: 'IIT Madras', degree: 'B.Tech', field: 'Computer Science', grade: '8.9', location: 'Chennai', details: [], start: date('2022', 2022), end: date('2026', 2026) }]
  r.experience = [{ id: 'x1', organization: 'Acme Labs', title: 'Intern', employment_type: 'internship', location: null, highlights: ['Cut API latency by 40%'], start: date('Jun 2025', 2025, 6), end: date('Aug 2025', 2025, 8, 'in_future') }]
  r.projects = [
    { id: 'p1', name: 'Price Tracker', role: null, url: 'https://github.com/riya/price-tracker', technologies: ['Go', 'Postgres'], highlights: ['Tracks 2,000 products'], start: null, end: null },
    { id: 'p2', name: 'Bad Link', role: null, url: 'mailto:riya.private@example.com', technologies: [], highlights: [], start: null, end: null },
  ]
  r.skills = [{ id: 's1', category: 'Languages', items: ['Go', 'TypeScript'] }]
  return r
}

const base = (over: Partial<PublicInput> = {}): PublicInput => ({
  handle: 'riya-sharma', name: 'Riya Sharma', direction: 'Backend internships', headline: 'Backend developer', updated_at: '2026-12-07T00:00:00Z',
  sections: publicSections, resume: resume(), original: resume(), ...over,
})

test('only the enabled sections are returned', () => {
  const profile = buildPublicProfile(base({ sections: ['projects', 'skills'] }))
  assert.deepEqual(Object.keys(profile.sections).sort(), ['projects', 'skills'])
})

test('nothing is shown when no section is enabled', () => {
  assert.deepEqual(buildPublicProfile(base({ sections: [] })).sections, {})
  assert.deepEqual(buildPublicProfile(base({ sections: ['nonsense', 'basics', 'email'] })).sections, {})
})

test('private fields never appear, even with every section on', () => {
  const output = JSON.stringify([buildPublicProfile(base()), buildJsonLd(buildPublicProfile(base()), 'https://example.org/p/riya-sharma')])
  for (const secret of ['riya.private@example.com', '+91 98765', '12 Rose Lane', 'Private summary', 'Pune', 'Chennai']) assert.ok(!output.includes(secret), secret)
})

test('links that are not web addresses are dropped', () => {
  const profile = buildPublicProfile(base())
  assert.deepEqual(profile.sections.links?.items.map((link) => link.url), ['https://github.com/riya'])
  assert.deepEqual(profile.sections.projects?.items.map((project) => project.url), ['https://github.com/riya/price-tracker', null])
})

test('direction falls back to the resume headline, then to nothing', () => {
  assert.equal(buildPublicProfile(base({ direction: '' })).direction, 'Backend developer')
  assert.equal(buildPublicProfile(base({ direction: '', headline: null })).direction, null)
})

test('a section that matches the uploaded resume is marked as such', () => {
  const block = buildPublicProfile(base()).sections.education
  assert.equal(block?.basis, 'resume')
  assert.deepEqual(block?.notes, [])
})

test('edited sections say so, and untouched ones stay checked', () => {
  const edited = resume()
  edited.skills[0].items.push('Rust')
  const profile = buildPublicProfile(base({ resume: edited }))
  assert.equal(profile.sections.skills?.basis, 'edited')
  assert.match(profile.sections.skills?.notes[0] ?? '', /not checked/)
  assert.equal(profile.sections.education?.basis, 'resume')
})

test('editing ids or key order alone does not count as an edit', () => {
  const copy = resume()
  copy.education[0].id = 'another-id'
  assert.equal(buildPublicProfile(base({ resume: copy })).sections.education?.basis, 'resume')
})

test('without an uploaded resume to compare, sections are unchecked but still shown', () => {
  const profile = buildPublicProfile(base({ original: null }))
  assert.equal(profile.sections.projects?.basis, 'unchecked')
  assert.equal(profile.sections.projects?.items.length, 2)
})

test('date problems are shown and counted, not hidden', () => {
  const block = buildPublicProfile(base()).sections.experience
  assert.equal(block?.date_issues, 1)
  assert.equal(block?.items[0].end?.issue, 'in_future')
  assert.match(block?.notes.join(' ') ?? '', /One date looks wrong/)
})

test('no resume means no sections, but the name and direction remain', () => {
  const profile = buildPublicProfile(base({ resume: null, original: null }))
  assert.deepEqual(profile.sections, {})
  assert.equal(profile.name, 'Riya Sharma')
})

test('JSON-LD describes the person, with dates only when they are valid', () => {
  const url = 'https://example.org/p/riya-sharma'
  const ld = buildJsonLd(buildPublicProfile(base()), url)
  const person = ld['@graph'][0] as Record<string, unknown>
  assert.equal(ld['@context'], 'https://schema.org')
  assert.equal(person['@type'], 'Person')
  assert.equal(person.url, url)
  assert.deepEqual(person.sameAs, ['https://github.com/riya'])
  assert.deepEqual(person.knowsAbout, ['Go', 'TypeScript'])
  const role = (person.memberOf as Record<string, unknown>[])[0]
  assert.equal(role.startDate, '2025-06')
  assert.equal(role.endDate, undefined)
  const work = ld['@graph'][1] as Record<string, unknown>
  assert.equal(work['@type'], 'CreativeWork')
  assert.deepEqual(work.creator, { '@id': person['@id'] })
})

test('JSON-LD leaves out sections that are off', () => {
  const person = buildJsonLd(buildPublicProfile(base({ sections: ['skills'] })), 'https://example.org/p/x')['@graph'][0] as Record<string, unknown>
  assert.equal(person.memberOf, undefined)
  assert.equal(person.alumniOf, undefined)
  assert.equal(person.sameAs, undefined)
  assert.ok(person.knowsAbout)
})

test('handles: valid ones pass', () => {
  for (const handle of ['riya', 'riya-sharma', 'riya-sharma-2', 'r2d2', 'a'.repeat(30)]) assert.equal(handleProblem(handle), null, handle)
})

test('handles: bad ones are explained', () => {
  const bad = ['ab', 'a'.repeat(31), 'Riya', 'riya_sharma', 'riya sharma', '-riya', 'riya-', 'ri--ya', 'riya.sharma', 'riyä', '../etc', '']
  for (const handle of bad) assert.ok(handleProblem(handle), handle)
})

test('handles: reserved words are refused', () => {
  for (const handle of reservedHandles.filter((word) => word.length >= 3)) assert.match(handleProblem(handle) ?? '', /kept for Standout/, handle)
  assert.ok(handleProblem('admin'))
  assert.ok(handleProblem('settings'))
})

test('a handle suggestion comes from the name and is always valid', () => {
  assert.equal(suggestHandle('Riya Sharma'), 'riya-sharma')
  assert.equal(suggestHandle('  José  Álvarez-Díaz '), 'jose-alvarez-diaz')
  assert.equal(suggestHandle('A'), '')
  assert.equal(suggestHandle('Admin'), '')
  assert.equal(suggestHandle('日本語'), '')
  const long = suggestHandle('Venkata Subramanian Chandrasekharan Iyer Junior')
  assert.equal(handleProblem(long), null)
  assert.ok(long.length <= 30)
})

test('the profile line goes last, above a signature, and is not added twice', () => {
  const url = 'https://example.org/p/riya'
  assert.equal(addProfileLine('Hi Ana,\n\nI built a thing.\n\nRiya', url), `Hi Ana,\n\nI built a thing.\n\nRiya\n\nMore about me: ${url}`)
  assert.equal(addProfileLine('Hi Ana.\n\n-- \nRiya Sharma', url), `Hi Ana.\n\nMore about me: ${url}\n\n-- \nRiya Sharma`)
  const once = addProfileLine('Hi', url)
  assert.equal(addProfileLine(once, url), once)
  assert.equal(addProfileLine('Hi\n\n\n', url), `Hi\n\nMore about me: ${url}`)
})
