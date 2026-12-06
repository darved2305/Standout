import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildFacts, mentions, templateDraft, verifyDraft, type Context } from './compose.ts'

const resume = {
  basics: { name: 'Riya Sharma', headline: null, email: null, phone: null, location: 'Pune, Maharashtra', summary: null, links: [] },
  education: [{ institution: 'Vishwakarma Institute of Technology', degree: 'B.Tech', field: 'Electronics', start: null, end: null, grade: null, location: null, details: [] }],
  experience: [{ organization: 'Zerodha', title: 'Backend Intern', employment_type: 'internship', start: null, end: null, location: null, highlights: [] }],
  projects: [{ name: 'Mandi Price Watch', role: null, url: 'https://github.com/riya/mandi', technologies: ['Python', 'FastAPI'], highlights: ['Sent SMS alerts to 1,200 farmers'], start: null, end: null }],
  activities: [], achievements: [], certifications: [], publications: [], skills: [{ category: null, items: ['Go', 'React'] }], languages: [], interests: [], other: [],
} as never

const ctx = (over: Partial<Context> = {}): Context => ({
  resume, display_name: 'Riya Sharma', direction: 'fintech',
  founder: { full_name: 'Neerav Jain', title: 'Founder', bio: 'Neerav studied at Vishwakarma Institute of Technology and later worked at Zerodha before starting Cityfurnish.' },
  startup: { name: 'Cityfurnish', one_liner: 'Commitment-free furniture rentals', industry: 'Consumer', city: 'Pune', batch: 'Winter 2019' },
  job: { title: 'Backend Engineer', skills: ['Go', 'Kubernetes'], url: 'https://www.ycombinator.com/companies/cityfurnish/jobs/1' },
  ...over,
})

test('word matching is whole-word and ignores accents and short names', () => {
  assert.equal(mentions('He studied at IIT Bombay', 'IIT Bombay'), true)
  assert.equal(mentions('Rapunzel', 'Pune'), false)
  assert.equal(mentions('born in Pune.', 'Pune'), true)
  assert.equal(mentions('anything', 'IT'), false)
  assert.equal(mentions('São Paulo', 'Sao Paulo'), true)
})

test('ties only appear when both sides really share something', () => {
  const ties = buildFacts(ctx()).filter((f) => f.side === 'tie').map((f) => f.text)
  assert.deepEqual(ties, [
    'You and Neerav Jain both have Vishwakarma Institute of Technology in their background',
    'You and Neerav Jain both have Zerodha in their background',
    'You are in Pune, where Cityfurnish is based',
    'The Backend Engineer role asks for Go, which you already use',
  ])
  assert.deepEqual(buildFacts(ctx({ founder: { full_name: 'Neerav Jain', title: null, bio: null }, job: null, startup: { name: 'X', one_liner: null, industry: null, city: 'Delhi', batch: null } })).filter((f) => f.side === 'tie'), [])
})

test('a student with no resume still gets a draft from company facts', () => {
  const c = ctx({ resume: null, job: null })
  const draft = templateDraft(c, buildFacts(c))
  assert.match(draft.body, /^Hi Neerav,/)
  assert.deepEqual(verifyDraft(draft, buildFacts(c), c, []), [])
})

test('the fallback template reads as a sentence, not a pasted bullet', () => {
  const c = ctx({ job: null, founder: { full_name: 'Ravi Kumar', title: null, bio: null } })
  const { body } = templateDraft(c, buildFacts(c))
  assert.match(body, /I'm Riya Sharma\. I built Mandi Price Watch using Python, FastAPI\./)
  assert.doesNotMatch(body, /1,200/)
})

test('the fallback template always passes its own verifier', () => {
  for (const c of [ctx(), ctx({ job: null }), ctx({ founder: { full_name: 'Ravi', title: null, bio: null } })]) {
    const facts = buildFacts(c)
    assert.deepEqual(verifyDraft(templateDraft(c, facts), facts, c, ['https://github.com/riya/mandi']), [])
  }
})

test('the verifier catches invented numbers, names, links and placeholders', () => {
  const c = ctx(); const facts = buildFacts(c)
  const good = 'Hi Neerav,\n\nWe both have Zerodha in our background, and I built Mandi Price Watch, which sent SMS alerts to 1,200 farmers. I saw you are hiring a Backend Engineer. Could I send a short note on how I would approach it? Happy to share the project link https://github.com/riya/mandi if useful.\n\nRiya Sharma'
  assert.deepEqual(verifyDraft({ subject: 'Backend Engineer at Cityfurnish', body: good }, facts, c, ['https://github.com/riya/mandi']), [])
  const bad = (body: string, subject = 'Hello there') => verifyDraft({ subject, body }, facts, c, ['https://github.com/riya/mandi'])
  assert.match(bad(good.replace('1,200', '50,000')).join(), /number not in your facts: 50,000/)
  assert.match(bad(good.replace('Zerodha in our', 'Google in our')).join(), /name not in your facts: Google/)
  assert.match(bad(good + ' See https://evil.example/x').join(), /link not from your profile/)
  assert.match(bad(good.replace('Hi Neerav', 'Hi [Name]')).join(), /placeholder/)
  assert.match(bad(good.replace('Hi Neerav', 'Hi there')).join(), /first name/)
  assert.match(bad('Hi Neerav, hello.').join(), /too short/)
  assert.match(bad(good + ' word'.repeat(150)).join(), /words; the limit/)
  assert.match(bad(good, 'a b c d e f g h i j k').join(), /subject/)
  assert.match(bad(good, 'Line\nbreak').join(), /one line/)
})

test('invented employers are caught even mid-sentence, but ordinary words are not flagged', () => {
  const c = ctx(); const facts = buildFacts(c)
  const sneaky = 'Hi Neerav,\n\nI spent two years leading engineering at Microsoft before this, and I would love to talk about the Backend Engineer role at Cityfurnish. Could we chat for 15 minutes this week about what the team needs right now?\n\nRiya Sharma'
  const problems = verifyDraft({ subject: 'Backend Engineer at Cityfurnish', body: sneaky }, facts, c, [])
  assert.match(problems.join(), /Microsoft/)
  assert.doesNotMatch(problems.join(), /Could|Backend|Cityfurnish/)
})
