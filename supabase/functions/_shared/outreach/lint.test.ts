import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildFacts, templateDraft, type Context } from './compose.ts'
import { applyFix, blockersOf, draftHash, lintEmail, sentencesOf, type Check, type CheckId } from './lint.ts'

const resume = {
  basics: { name: 'Riya Sharma', headline: null, email: null, phone: null, location: 'Pune, Maharashtra', summary: null, links: [] },
  education: [{ institution: 'Vishwakarma Institute of Technology', degree: 'B.Tech', field: 'Electronics', start: null, end: null, grade: null, location: null, details: [] }],
  experience: [{ organization: 'Zerodha', title: 'Backend Intern', employment_type: 'internship', start: null, end: null, location: null, highlights: [] }],
  projects: [{ name: 'Mandi Price Watch', role: null, url: null, technologies: ['Python'], highlights: [], start: null, end: null }],
  activities: [], achievements: [], certifications: [], publications: [], skills: [{ category: null, items: ['Go'] }], languages: [], interests: [], other: [],
} as never

const ctx = (job: Context['job']): Context => ({
  resume, display_name: 'Riya Sharma', direction: 'fintech',
  founder: { full_name: 'Neerav Jain', title: 'Founder', bio: 'Neerav studied at Vishwakarma Institute of Technology and later worked at Zerodha before starting Cityfurnish.' },
  startup: { name: 'Cityfurnish', one_liner: 'Commitment-free furniture rentals', industry: 'Consumer', city: 'Pune', batch: 'Winter 2019' }, job,
})
const role = { title: 'Backend Engineer', skills: ['Go'], url: 'https://www.ycombinator.com/companies/cityfurnish/jobs/1' }
const lintCtx = (job: Context['job'] = role) => ({ facts: buildFacts(ctx(job)), founder: 'Neerav Jain', company: 'Cityfurnish' })
const run = (draft: { subject: string; body: string }, job: Context['job'] = role) => lintEmail(draft, lintCtx(job))
const get = (checks: Check[], id: CheckId) => checks.find((check) => check.id === id)!

const good = { subject: 'Backend Engineer at Cityfurnish', body: 'Hi Neerav,\n\nI saw Cityfurnish is hiring a Backend Engineer, and I built Mandi Price Watch in Python after my Backend Intern year at Zerodha. Would you be open to a 15-minute chat this week about the role?\n\nRiya' }

test('a short, specific draft with one easy ask passes every check', () => {
  const result = run(good)
  assert.deepEqual(result.checks.filter((check) => !check.ok).map((check) => check.id), [])
  assert.equal(result.passed, result.total)
  assert.equal(result.total, 10)
})

test('the score is the share of checks passed, and each failure explains itself', () => {
  const result = run({ subject: 'Hi', body: 'Hi Neerav,\n\nI hope this finds you well. I am a huge fan of your amazing work and passionate about startups. Check github.com/riya and https://riya.dev/x.\n\nCould we talk? Can you share a role? Please let me know.\n\nRiya' })
  assert.equal(result.passed, result.checks.filter((check) => check.ok).length)
  assert.deepEqual(result.checks.filter((check) => !check.ok).map((check) => check.id), ['subject', 'ask', 'specific', 'opening', 'flattery', 'links'])
  for (const check of result.checks) assert.ok(check.note.length > 8 && check.note.length < 140, check.note)
})

test('length, reading time and subject follow the word counts', () => {
  const long = { subject: 'A subject with way too many words to read in an inbox', body: `Hi Neerav,\n\n${'I build things for Cityfurnish every day. '.repeat(30)}\n\nRiya` }
  const result = run(long)
  assert.equal(get(result.checks, 'length').ok, false)
  assert.match(get(result.checks, 'length').note, /Cut \d+/)
  assert.equal(get(result.checks, 'reading').ok, false)
  assert.equal(get(result.checks, 'subject').ok, false)
  assert.equal(get(run(good).checks, 'reading').note, 'About 11 seconds to read.')
})

test('asks are counted by sentence, and a short yes-or-no question is easy to answer', () => {
  const none = run({ ...good, body: 'Hi Neerav,\n\nI built Mandi Price Watch for Cityfurnish.\n\nRiya' })
  assert.equal(get(none.checks, 'ask').ok, false)
  assert.match(get(none.checks, 'ask').note, /No ask/)
  const open = run({ ...good, body: 'Hi Neerav,\n\nI built Mandi Price Watch for Cityfurnish. What is the team working on right now?\n\nRiya' })
  assert.equal(get(open.checks, 'ask').ok, true)
  assert.equal(get(open.checks, 'easy_yes').ok, false)
  assert.ok(get(open.checks, 'easy_yes').fix)
  assert.equal(get(none.checks, 'easy_yes').fix, undefined)
  assert.equal(get(run({ ...good, body: good.body.replace('Would you be open to a 15-minute chat this week about the role?', 'Could I send my resume? Would you read it? Can we talk?') }).checks, 'ask').ok, false)
})

test('the easy-yes fix adds one line before the sign-off and leaves the rest alone', () => {
  const draft = { ...good, body: 'Hi Neerav,\n\nI built Mandi Price Watch for Cityfurnish. What is the team working on right now?\n\nRiya' }
  const fix = get(run(draft).checks, 'easy_yes').fix!
  assert.equal(applyFix(draft.body, fix), 'Hi Neerav,\n\nI built Mandi Price Watch for Cityfurnish. What is the team working on right now?\n\nA one-line reply is all I need.\n\nRiya')
})

test('a stock opening line is caught and removed in one click', () => {
  const draft = { ...good, body: 'Hi Neerav, I hope this finds you well. I saw Cityfurnish is hiring a Backend Engineer. Would you be open to a 15-minute chat?\n\nRiya' }
  const opening = get(run(draft).checks, 'opening')
  assert.equal(opening.ok, false)
  assert.equal(applyFix(draft.body, opening.fix!), 'Hi Neerav, I saw Cityfurnish is hiring a Backend Engineer. Would you be open to a 15-minute chat?\n\nRiya')
  const split = 'Hi Neerav,\n\nI hope this finds you well. I saw Cityfurnish is hiring a Backend Engineer.\n\nRiya'
  assert.equal(applyFix(split, get(run({ ...good, body: split }).checks, 'opening').fix!), 'Hi Neerav,\n\nI saw Cityfurnish is hiring a Backend Engineer.\n\nRiya')
  for (const line of ['My name is Riya and I am a student.', 'I am a third-year student at VIT.', 'I came across your company online.']) {
    assert.equal(get(run({ ...good, body: `Hi Neerav,\n\n${line} Would you be open to a chat about Cityfurnish?\n\nRiya` }).checks, 'opening').ok, false, line)
  }
})

test('flattery words are listed and the adjective can be removed without breaking the sentence', () => {
  const draft = { ...good, body: 'Hi Neerav,\n\nI love your amazing work at Cityfurnish. Would you be open to a 15-minute chat?\n\nRiya' }
  const flattery = get(run(draft).checks, 'flattery')
  assert.equal(flattery.ok, false)
  assert.equal(applyFix(draft.body, flattery.fix!), 'Hi Neerav,\n\nI love your work at Cityfurnish. Would you be open to a 15-minute chat?\n\nRiya')
  assert.equal(applyFix('Hi Neerav,\n\nNothing here.', flattery.fix!), null)
})

test('how much of the draft is about them uses the facts and ignores the boilerplate closer', () => {
  const withRole = templateDraft(ctx(role), buildFacts(ctx(role)))
  assert.equal(get(run(withRole).checks, 'specific').ok, true)
  assert.equal(get(run({ ...good, body: 'Hi Neerav,\n\nI like learning new things. I work hard and ship often. Would you be open to a chat?\n\nRiya' }).checks, 'specific').ok, false)
  const closer = 'If this isn\'t a fit, no worries, I won\'t follow up more than once.'
  assert.equal(sentencesOf(`Hi Neerav,\n\nI built Mandi Price Watch.\n\n${closer}\n\nRiya`).length, 2)
  const bare = run({ ...good, body: `Hi Neerav,\n\nCityfurnish rents furniture. I like it. ${closer}\n\nRiya` }, null)
  assert.match(get(bare.checks, 'specific').note, /1 of 2/)
})

test('links count in every common form and the same link twice counts once', () => {
  const links = (text: string) => get(run({ ...good, body: `Hi Neerav,\n\nWould you read this? ${text}\n\nRiya` }).checks, 'links')
  assert.equal(links('No link.').ok, true)
  assert.equal(links('See github.com/riya/mandi.').ok, true)
  assert.equal(links('See https://riya.dev and https://riya.dev.').ok, true)
  assert.equal(links('See github.com/riya and www.riya.dev and https://x.io/a.').ok, false)
  assert.equal(links('Write to riya@gmail.com or use Next.js.').ok, true)
})

test('stock phrases and copied lines make it sound like a template', () => {
  const template = (text: string) => get(run({ ...good, body: `Hi Neerav,\n\n${text}\n\nRiya` }).checks, 'template')
  assert.equal(template('I am passionate about furniture and would love to pick your brain at Cityfurnish.').ok, false)
  assert.equal(template('I am passionate about furniture at Cityfurnish.').ok, true)
  assert.equal(template('I built a price tracker for farmers. I built a price tracker for farmers.').ok, false)
})

test('only real blockers stop a test send', () => {
  assert.deepEqual(blockersOf({ subject: '', body: good.body }), ['Add a subject.'])
  assert.deepEqual(blockersOf({ subject: 'Hello', body: '   ' }), ['Write your message.'])
  assert.deepEqual(blockersOf(good), [])
  assert.deepEqual(blockersOf({ subject: 'Hello', body: `Hi Neerav,\n\n${'word '.repeat(140)}` }), [])
  assert.match(blockersOf({ subject: 'Hello', body: `Hi Neerav,\n\n${'word '.repeat(220)}` })[0], /222 words/)
  assert.equal(blockersOf({ subject: ' ', body: '' }).length, 2)
})

test('the hash changes with the text and ignores surrounding whitespace', () => {
  assert.equal(draftHash(good), draftHash({ subject: ` ${good.subject}`, body: `${good.body}\n` }))
  assert.notEqual(draftHash(good), draftHash({ ...good, body: good.body.replace('15', '20') }))
  assert.match(draftHash(good), /^[0-9a-f]{8}$/)
})
