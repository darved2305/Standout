import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkSuggestion, dueDate, intents, nextStep, parseIntent } from './reply.ts'

test('every intent has a next step with a sensible stage and due date', () => {
  for (const intent of intents) {
    const step = nextStep(intent)
    assert.ok(step.action.length > 10, intent)
    assert.ok(['replied', 'call', 'closed'].includes(step.stage))
    assert.ok(step.dueInDays === null || (step.dueInDays > 0 && step.dueInDays <= 30))
  }
  assert.equal(nextStep('meeting').stage, 'call')
  assert.equal(nextStep('decline').stage, 'closed')
  assert.equal(nextStep('decline').dueInDays, null)
  assert.equal(nextStep('not_now').dueInDays, 30)
})

test('due dates count from today and cross month and year ends', () => {
  assert.equal(dueDate(1, new Date('2026-12-06T23:30:00Z')), '2026-12-07')
  assert.equal(dueDate(30, new Date('2026-12-06T00:00:00Z')), '2027-01-05')
  assert.equal(dueDate(2, new Date('2026-02-27T12:00:00Z')), '2026-03-01')
  assert.equal(dueDate(null), null)
})

test('anything a model says that is not a known intent becomes unclear', () => {
  assert.equal(parseIntent('meeting'), 'meeting')
  for (const bad of ['Meeting', 'wire me money', '', null, undefined, 3, {}, ['meeting']]) assert.equal(parseIntent(bad), 'unclear')
})

test('suggested replies may not carry links, addresses, placeholders or invented numbers', () => {
  const exchange = 'Hi Asha, could we talk Thursday at 4pm? I built Mandi Price Watch for 1,200 farmers. Happy to chat on Thursday.'
  assert.ok(checkSuggestion('Thursday at 4pm works for me. Thanks for getting back to me, Asha.', exchange))
  assert.ok(checkSuggestion('Thanks Asha. I can do a 15 minute call any day this week.', exchange))
  for (const bad of ['Sure, see https://evil.example', 'Write me at x@evil.com please and thank you', 'Hi [Name], thanks for replying to me.', 'We grew revenue 450% last year, so a call helps.', 'Short', 'x'.repeat(901)]) {
    assert.equal(checkSuggestion(bad, exchange), null, bad)
  }
})

import { guessIntent } from './reply.ts'

test('the fallback reading of a reply recognises the common cases and defaults to unclear', () => {
  const cases: [string, string][] = [
    ['I am out of office until 12 Dec with limited access to email.', 'auto_reply'],
    ['Thanks for writing, but unfortunately we are not hiring right now.', 'decline'],
    ['Not right now, can you reach out again in a few months?', 'not_now'],
    ['Happy to talk! Are you free on Thursday for a quick call?', 'meeting'],
    ['What kind of backend work have you done?', 'question'],
    ['Sounds good, thanks for reaching out.', 'interested'],
    ['Please talk to Ravi, he handles hiring. Cc\'d him here.', 'referral'],
    ['ok', 'unclear'],
    ['', 'unclear'],
  ]
  for (const [text, expected] of cases) assert.equal(guessIntent(text), expected, text)
})
