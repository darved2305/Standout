import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readPrompt, swapLine, unsupported, verifyRead, type ReadSource } from './read.ts'

const source: ReadSource = {
  draft: {
    subject: 'Backend Engineer at Cityfurnish',
    body: 'Hi Neerav,\n\nI built Mandi Price Watch in Python, which sent SMS alerts to 1,200 farmers. Would you be open to a 15-minute chat about the Backend Engineer role?\n\nRiya',
  },
  facts: [
    { id: 'f1', side: 'you', text: 'Backend Intern at Zerodha', source: 'Your resume · Experience' },
    { id: 'f2', side: 'them', text: 'Cityfurnish: Commitment-free furniture rentals', source: 'Company page' },
  ],
  founder: { full_name: 'Neerav Jain', title: 'Founder', bio: 'Neerav worked at Zerodha before starting Cityfurnish in Pune.' },
  startup: { name: 'Cityfurnish', one_liner: 'Commitment-free furniture rentals', industry: 'Consumer', city: 'Pune', batch: 'Winter 2019' },
  roles: [{ title: 'Backend Engineer', location: 'Pune', skills: ['Go', 'Kubernetes'] }],
}

const valid = {
  notice: 'The Zerodha link and the 1,200 farmers figure stand out.',
  unclear: ['It does not say how Python and Go relate to the role'],
  reply: 'maybe',
  reason: 'The ask is small, but nothing ties your work to what Cityfurnish builds.',
  weakest: 'I built Mandi Price Watch in Python, which sent SMS alerts to 1,200 farmers.',
  stronger: 'I built Mandi Price Watch in Python and sent SMS alerts to 1,200 farmers, the kind of backend work your Backend Engineer role needs.',
}
const verify = (patch: Record<string, unknown>) => verifyRead({ ...valid, ...patch }, source)

test('a read that stays within the draft and the founder data is accepted unchanged', () => {
  const result = verifyRead(valid, source)
  assert.deepEqual(result.problems, [])
  assert.deepEqual(result.read, valid)
})

test('numbers, links and names that are not in the sources are rejected in every field', () => {
  for (const [field, value, fragment] of [
    ['stronger', 'I built Mandi Price Watch and grew it to 50,000 users on Cityfurnish.', 'number 50,000'],
    ['reason', 'The founder will be impressed that you worked at Razorpay.', 'name Razorpay'],
    ['notice', 'The first thing I see is the link to https://evil.example/riya.', 'link https://evil.example/riya'],
  ] as const) {
    const result = verify({ [field]: value })
    assert.equal(result.read, null, field)
    assert.ok(result.problems.some((problem) => problem.includes(fragment)), `${field}: ${result.problems}`)
  }
})

test('the stronger line may not bring in new claims in plain words either', () => {
  const result = verify({ stronger: 'I shipped a payments dashboard processing settlements for Cityfurnish at scale.' })
  assert.equal(result.read, null)
  assert.match(result.problems.join(), /words not in the source/)
})

test('the weakest line must be a line of the email and the stronger one a different single sentence', () => {
  assert.equal(verify({ weakest: 'I am great at everything.' }).read, null)
  assert.equal(verify({ stronger: valid.weakest }).read, null)
  assert.equal(verify({ stronger: 'I built Mandi Price Watch in Python. I sent SMS alerts to 1,200 farmers.' }).read, null)
  assert.equal(verify({ stronger: 'too short' }).read, null)
})

test('the answer must have the fixed shape', () => {
  for (const bad of [null, 'text', [], {}, { ...valid, reply: 'definitely' }, { ...valid, unclear: ['a', 'b', 'c', 'd'].map((item) => `${item} thing missing`) }, { ...valid, notice: 'short' }, { ...valid, reason: 'two\nlines of reason' }]) {
    assert.equal(verifyRead(bad, source).read, null, JSON.stringify(bad))
  }
  assert.ok(verify({ unclear: [] }).read, 'an empty list of unclear things is fine')
})

test('sentence-initial capitals and words from the sources are not mistaken for inventions', () => {
  assert.deepEqual(unsupported('Cityfurnish rents furniture. Python and Zerodha show up. Would you reply?', 'Cityfurnish Python Zerodha furniture'), [])
  assert.deepEqual(unsupported('First thing.\nSecond thing', ''), [])
  assert.deepEqual(unsupported('They worked at Razorpay', 'Zerodha'), ['name Razorpay'])
})

test('the weakest line is swapped only while it is still in the email', () => {
  const read = verifyRead(valid, source).read!
  assert.equal(swapLine(source.draft.body, read)?.includes(valid.stronger), true)
  assert.equal(swapLine(source.draft.body, read)?.includes('Would you be open'), true)
  assert.equal(swapLine(source.draft.body.replace('Python', 'Go'), read), null)
})

test('the prompt carries the founder data and the draft, and leaves out facts the founder wouldn’t know', () => {
  const prompt = readPrompt(source)
  for (const part of ['Name: Neerav Jain', 'Company: Cityfurnish', 'Open roles: Backend Engineer', '- Backend Intern at Zerodha', '<<<EMAIL', 'Subject: Backend Engineer at Cityfurnish']) assert.ok(prompt.includes(part), part)
  assert.ok(!prompt.includes('- Cityfurnish: Commitment'))
})
