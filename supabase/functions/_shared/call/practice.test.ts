import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sampleEvidence } from './fixture.ts'
import { planTopics, storyQuestion, summaryFromTurns, verifyFeedback, verifyQuestion, verifySummary } from './practice.ts'
import type { Brief, Turn } from './types.ts'

const ev = sampleEvidence()
const brief = (asks: number, stories: number): Brief => ({
  who: [], company: '', questions: [], avoid: [], notes: [],
  they_want: Array.from({ length: asks }, (_, i) => ({ point: `p${i}`, ask: `Ask ${i}?`, source: 's' })),
  stories: Array.from({ length: stories }, (_, i) => ({ entry: i === 0 ? 'Backend intern at Zoho' : `Project: Thing ${i}`, line: 'l', angle: 'a' })),
})

test('the five topics take turns between what they want to know and the student’s stories', () => {
  assert.deepEqual(planTopics(brief(4, 3)).map((t) => t.kind), ['ask', 'story', 'ask', 'story', 'ask'])
  assert.deepEqual(planTopics(brief(3, 1)).map((t) => t.kind), ['ask', 'story', 'ask', 'ask'])
  assert.equal(planTopics(brief(0, 0)).length, 0)
  assert.equal(planTopics(brief(5, 5)).length, 5)
})

test('a story topic names the project or the employer', () => {
  assert.equal(storyQuestion('Project: Mandi Price Watch'), 'Tell me about your project Mandi Price Watch.')
  assert.equal(storyQuestion('Backend intern at Zoho'), 'Tell me about your time at Zoho.')
})

const answer = 'At Zoho I cut report generation time from 40s to 9s by caching Postgres queries, so the billing team could run it daily.'
const okFeedback = { answered: 'yes', used_example: true, example_line_id: 'L1', suggest_line_id: null, tighten: 'Say how you measured the 9s result.' }

test('feedback keeps a resume example only when the answer really draws on that line', () => {
  const kept = verifyFeedback(okFeedback, ev, [], 'Tell me about your time at Zoho.', answer)
  assert.ok(!('problem' in kept))
  assert.equal((kept as { example: string }).example, 'Backend intern at Zoho: Cut report generation time from 40s to 9s by caching Postgres queries')
  const claimed = verifyFeedback({ ...okFeedback, example_line_id: 'L3' }, ev, [], 'q?', answer)
  assert.equal((claimed as { example: unknown }).example, null, 'L3 is about crop prices; the answer never mentions it')
  const invented = verifyFeedback({ ...okFeedback, example_line_id: 'L42' }, ev, [], 'q?', answer)
  assert.equal((invented as { example: unknown }).example, null)
  const none = verifyFeedback({ ...okFeedback, used_example: false }, ev, [], 'q?', answer)
  assert.equal((none as { example: unknown }).example, null)
})

test('a suggested line must be a real resume line that fits the question', () => {
  const vague = 'I like working in teams and learning quickly.'
  const fb = verifyFeedback({ ...okFeedback, used_example: false, example_line_id: null, suggest_line_id: 'L3', tighten: 'Add one real example.' }, ev, [], 'Tell me about your project Mandi Price Watch.', vague)
  assert.equal((fb as { suggest: string }).suggest, 'Project: Mandi Price Watch: Scrapes daily crop prices for 1,200 farmers and sends SMS alerts')
  const off = verifyFeedback({ ...okFeedback, used_example: false, example_line_id: null, suggest_line_id: 'L2', tighten: 'Add one real example.' }, ev, [], 'Tell me about your project Mandi Price Watch.', vague)
  assert.equal((off as { suggest: unknown }).suggest, null)
})

test('feedback that is malformed, invents a fact or carries a link is rejected with a reason', () => {
  assert.match((verifyFeedback({ ...okFeedback, answered: 'maybe' }, ev, [], 'q?', answer) as { problem: string }).problem, /yes, partly or no/)
  assert.match((verifyFeedback({ ...okFeedback, tighten: 'Mention your win at Google Summer of Code.' }, ev, [], 'q?', answer) as { problem: string }).problem, /Google/)
  assert.match((verifyFeedback({ ...okFeedback, tighten: 'Share your repo at https://github.com/x.' }, ev, [], 'q?', answer) as { problem: string }).problem, /link/)
  assert.match((verifyFeedback(null, ev, [], 'q?', answer) as { problem: string }).problem, /answered/)
})

test('the student’s own words may be quoted back, but nothing else new', () => {
  const turns: Turn[] = [{ question: 'Tell me about your time at Zoho.', answer: 'I worked with Celery workers on invoices.' }]
  assert.equal(verifyQuestion('You mentioned Celery workers. How did they fail?', ev, turns), 'You mentioned Celery workers. How did they fail?')
  assert.equal(verifyQuestion('How did Kafka help you there?', ev, turns), null)
  assert.equal(verifyQuestion('Tell me more about that', ev, turns), null)
  assert.equal(verifyQuestion('Mail me at a@b.com, ok?', ev, turns), null)
})

test('a summary that invents something falls back to one built from the feedback already given', () => {
  const turns: Turn[] = [
    { question: 'q1?', answer: 'a1', feedback: { answered: 'yes', example: 'Backend intern at Zoho: Cut report time', suggest: null, tighten: 'Name the number you improved.' } },
    { question: 'q2?', answer: 'a2', feedback: { answered: 'partly', example: null, suggest: null, tighten: 'Give one example from a project.' } },
  ]
  assert.equal(verifySummary({ went_well: 'You led a team at Amazon.', fix: 'Be shorter.' }, ev, turns), null)
  assert.deepEqual(verifySummary({ went_well: 'You used the Zoho caching story.', fix: 'Give one example from a project.' }, ev, turns), { went_well: 'You used the Zoho caching story.', fix: 'Give one example from a project.' })
  const fallback = summaryFromTurns(turns)
  assert.match(fallback.went_well, /1 of 2 answers/)
  assert.match(fallback.went_well, /directly 1 time\./)
  assert.equal(fallback.fix, 'Give one example from a project.')
})
