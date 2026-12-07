import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mentions } from '../../supabase/functions/_shared/outreach/compose.ts'
import { buildIndex, indexFor, KIND_POINTS, multiplier, rareNote, rarity, RARITY, studentEntities, tiePoints, tieText, variants } from '../src/lib/startups/rarity.ts'
import { matchStartup, rankStartups } from '../src/lib/startups/match.ts'
import { rankPeople } from '../src/lib/startups/people.ts'
import { SAVED_AT, savedStartups } from './live-fixture.ts'

const resume = (over: Record<string, unknown> = {}) => ({ basics: { location: null }, education: [], experience: [], activities: [], projects: [], achievements: [], skills: [], interests: [], ...over })
const profile = (over: Record<string, unknown> = {}) => ({ display_name: 'Riya Sharma', interests: ['engineering'], opportunities: ['internship'], direction: '', resume: resume(over) }) as never

test('rarity is inverse frequency: everyone has it scores 0, one in a thousand scores near 0.9', () => {
  assert.equal(rarity(1000, 1000), 0)
  assert.ok(rarity(400, 1000) < 0.15, 'a thing 40% of founders have is barely rare')
  assert.ok(rarity(2, 1000) > 0.8, 'a thing 2 of 1,000 founders have is rare')
  assert.ok(rarity(1, 1000) < 1)
  const scores = [1, 2, 5, 20, 100, 400, 1000].map((count) => rarity(count, 1000))
  assert.deepEqual([...scores].sort((a, b) => b - a), scores, 'more common is never rarer')
})

test('rarity edge cases: out-of-range counts are clamped and a tiny sample says nothing', () => {
  assert.equal(rarity(0, 500), rarity(1, 500))
  assert.equal(rarity(900, 500), 0)
  assert.equal(rarity(1, RARITY.minSample - 1), 0.5)
  assert.equal(rarity(1, RARITY.minSample) > 0.5, true)
  for (const total of [0, -5, NaN]) assert.equal(rarity(3, total), 0.5)
  assert.equal(multiplier(1000, 1000), RARITY.floor, 'a common tie keeps its floor')
  assert.ok(multiplier(1, 1000) < 1)
})

test('a rare school is worth more than a common city, and an unknown kind is worth nothing', () => {
  assert.ok(tiePoints('school', 2, 1000) > tiePoints('city', 400, 1000) * 4)
  assert.ok(tiePoints('school', 2, 1000) > tiePoints('skill', 2, 1000), 'kinds keep their order at equal rarity')
  assert.equal(tiePoints('hobby', 2, 1000), 0)
  assert.equal(tiePoints('toString', 2, 1000), 0)
  assert.equal(tiePoints('school', 1000, 1000), KIND_POINTS.school * RARITY.floor)
})

test('the rare marker appears only for few founders and enough data', () => {
  assert.equal(rareNote(3, 1000, 'founder'), 'Only 3 founders here share this')
  assert.equal(rareNote(1, 1000, 'founder'), 'Only 1 founder here shares this')
  assert.equal(rareNote(RARITY.rareAt, 1000, 'founder'), `Only ${RARITY.rareAt} founders here share this`)
  assert.equal(rareNote(RARITY.rareAt + 1, 1000, 'founder'), undefined)
  assert.equal(rareNote(2, RARITY.minSample - 1, 'founder'), undefined)
  assert.equal(rareNote(4, 600, 'company', 'Rust'), 'Only 4 companies here ask for Rust')
})

test('names match across the forms an institute goes by, and are never guessed beyond that', () => {
  assert.deepEqual(variants('Indian Institute of Technology, Bombay'), ['indian institute of technology bombay', 'iit bombay'])
  assert.deepEqual(variants('IIT Delhi'), ['iit delhi', 'indian institute of technology delhi'])
  assert.ok(variants('National Institute of Technology Trichy').includes('nit trichy'))
  assert.ok(variants('IIIT Hyderabad').includes('international institute of information technology hyderabad'))
  assert.deepEqual(variants('Indian Institute of Science'), ['indian institute of science'])
  assert.deepEqual(variants('IIT-B'), ['iit b'])
  assert.ok(variants('Node.js').includes('node'))
  assert.deepEqual(variants('Go'), ['go'])
  assert.ok(mentions('Studied at IIT Bombay and worked at Zerodha', variants('Indian Institute of Technology Bombay')[1]))
})

test('student entities: an empty profile has none, generic names are dropped, repeats are kept once', () => {
  assert.deepEqual(studentEntities(null), [])
  assert.deepEqual(studentEntities({ display_name: 'A', interests: [], opportunities: [], direction: '', resume: null } as never), [])
  assert.deepEqual(studentEntities(profile()), [])
  const found = studentEntities(profile({
    education: [{ institution: 'IIT Delhi' }, { institution: 'University' }, { institution: '  ' }],
    experience: [{ organization: 'Zerodha' }, { organization: 'IIT Delhi' }, { organization: 'Self-employed' }],
    activities: [{ organization: 'Zerodha' }], projects: [{ technologies: ['Rust', 'rust'] }], skills: [{ items: ['Rust', 'React.js', ''] }], interests: ['Chess'],
  }))
  assert.deepEqual(found.map((e) => `${e.kind}:${e.label}`), ['school:IIT Delhi', 'employer:Zerodha', 'skill:Rust', 'skill:React.js', 'interest:Chess'])
})

test('on the saved sample of real founders, counts match a plain search and rarer ties score higher', () => {
  const startups = savedStartups()
  const student = profile({ education: [{ institution: 'Indian Institute of Technology Delhi' }, { institution: 'IIT Roorkee' }], experience: [{ organization: 'Goldman Sachs' }, { organization: 'Google' }] })
  const bios = startups.flatMap((s) => s.startup_founders).filter((f) => f.bio)
  const holders = (name: string) => bios.filter((f) => mentions(f.bio!, name)).length
  assert.ok(holders('IIT Delhi') >= 5, 'the saved sample has real IIT Delhi founders')

  const index = buildIndex(startups, student)
  const ties = [...index.tiesOf.values()].flat()
  const count = (label: string) => ties.find((t) => t.label === label)!.count
  assert.equal(count('Indian Institute of Technology Delhi'), holders('IIT Delhi') + holders('Indian Institute of Technology Delhi'))
  assert.equal(count('IIT Roorkee'), holders('IIT Roorkee'))
  assert.equal(count('Google'), holders('Google'))
  const points = (label: string) => ties.find((t) => t.label === label)!.points
  assert.ok(count('IIT Roorkee') < count('Indian Institute of Technology Delhi') && points('IIT Roorkee') > points('Indian Institute of Technology Delhi'))
  assert.ok(ties.every((t) => t.total === bios.length || t.kind === 'city'))
})

test('a founder is a tie only for what their own bio says, and the home city follows its other names', () => {
  const startups = savedStartups()
  const student = profile({ basics: { location: 'Bangalore, Karnataka' }, experience: [{ organization: 'Goldman Sachs' }] })
  const index = indexFor(startups, student)
  for (const startup of startups) for (const founder of startup.startup_founders) {
    const ties = index.tiesOf.get(founder.id) ?? []
    assert.equal(ties.some((t) => t.label === 'Goldman Sachs'), !!founder.bio && mentions(founder.bio, 'Goldman Sachs'))
    assert.equal(ties.some((t) => t.kind === 'city'), startup.city === 'Bengaluru')
  }
  const gurgaon = buildIndex(startups, profile({ basics: { location: 'Gurgaon' } }))
  assert.ok([...gurgaon.tiesOf.values()].flat().some((t) => t.kind === 'city' && t.label === 'Gurugram'))
})

test('a student with no resume, or founders with no bios, produce no ties and no errors', () => {
  const startups = savedStartups()
  assert.equal(buildIndex(startups, null).tiesOf.size, 0)
  assert.equal(buildIndex([], profile({ education: [{ institution: 'IIT Delhi' }] })).tiesOf.size, 0)
  const bare = startups.map((s) => ({ ...s, startup_founders: s.startup_founders.map((f) => ({ ...f, bio: null })) }))
  assert.equal(buildIndex(bare, profile({ education: [{ institution: 'IIT Delhi' }] })).tiesOf.size, 0)
  assert.deepEqual(rankPeople([], null), [])
})

test('the index is built once per list and student', () => {
  const startups = savedStartups()
  const a = profile({ experience: [{ organization: 'Google' }] })
  assert.equal(indexFor(startups, a), indexFor(startups, a))
  assert.notEqual(indexFor(startups, a), indexFor(startups, profile({ experience: [{ organization: 'Google' }] })))
  assert.equal(indexFor(startups, null), indexFor(startups, null))
})

test('a rare shared school lifts a founder above a bigger but untied company, and says why', () => {
  const startups = savedStartups()
  const student = profile({ education: [{ institution: 'IIT Roorkee' }], experience: [{ organization: 'Google' }] })
  const ranked = rankPeople(startups, student, '', SAVED_AT)
  const top = ranked.slice(0, 4)
  assert.ok(top.every((r) => r.match.groups.share.length > 0), 'the top of People is people who share something')
  const first = top[0].match.groups.share
  assert.ok(first.some((reason) => /IIT Roorkee|Google/.test(reason.text) && reason.note?.startsWith('Only ')), 'a rare tie carries the plain marker')
  assert.deepEqual(ranked.map((r) => r.score), [...ranked.map((r) => r.score)].sort((a, b) => b - a))
})

test('tie text names the founder only where the card does not', () => {
  const tie = { kind: 'employer', label: 'Zerodha', count: 2, total: 100, points: 5 } as const
  assert.equal(tieText(tie, 'Acme', null), 'You both have Zerodha in your background')
  assert.equal(tieText(tie, 'Acme', 'Asha Rao'), 'You and Asha Rao both have Zerodha in your background')
  assert.equal(tieText({ ...tie, kind: 'city', label: 'Pune' }, 'Acme', null), 'You are in Pune, where Acme is based')
  assert.equal(tieText({ ...tie, kind: 'skill', label: 'Rust' }, 'Acme', 'Asha Rao'), 'Asha Rao’s bio mentions Rust, which is on your resume')
})

test('a skill few companies ask for is worth more than one most ask for', () => {
  const startups = savedStartups()
  const index = indexFor(startups, null)
  const asking = (skill: string) => startups.filter((s) => s.startup_jobs.some((j) => j.skills.some((k) => k.toLowerCase() === skill))).length
  const common = ['python', 'javascript', 'react'].sort((a, b) => asking(b) - asking(a))[0]
  const rare = ['rust', 'solidity', 'kubernetes', 'golang'].filter((skill) => asking(skill) >= 1).sort((a, b) => asking(a) - asking(b))[0]
  assert.ok(asking(rare) < asking(common))
  const job = (skills: string[]) => [{ id: 'j', title: 'Engineer', role: null, employment_type: null, location: null, remote: false, salary: null, equity: null, min_experience: null, skills, url: 'u', posted_at: null, source: 'yc' }]
  const base = startups[0]
  const withSkill = (skill: string) => matchStartup({ ...base, startup_jobs: job([skill]) }, profile({ skills: [{ items: [common, rare] }] }), SAVED_AT, index).score
  assert.ok(withSkill(rare) > withSkill(common))
  assert.ok(index.asked.get(common)! >= asking(common))
})

test('ranking about a thousand founders is fast', () => {
  const startups = savedStartups(5)
  assert.ok(startups.flatMap((s) => s.startup_founders).length >= 1000)
  const student = profile({
    basics: { location: 'Bengaluru' }, education: [{ institution: 'IIT Delhi' }], experience: [{ organization: 'Goldman Sachs' }, { organization: 'Amazon' }],
    skills: [{ items: ['Python', 'React', 'TypeScript', 'Rust', 'SQL'] }], interests: ['Chess', 'Travel'],
  })
  const started = performance.now()
  const people = rankPeople(startups, student, '', SAVED_AT)
  const companies = rankStartups(startups, student, { query: '', hiringOnly: false, area: '' }, SAVED_AT)
  const took = performance.now() - started
  assert.equal(people.length, startups.flatMap((s) => s.startup_founders).length)
  assert.equal(companies.length, startups.length)
  assert.ok(took < 250, `ranking took ${took.toFixed(0)} ms`)
})
