import assert from 'node:assert/strict'
import { test } from 'node:test'
import { corpusOf, entries, render } from './evidence.ts'
import { sampleEvidence } from './fixture.ts'
import { briefAsNotes } from './notes.ts'
import { isComplete, merge, missing, notesFor, problemWith, shares, unsupported, verifyBrief } from './verify.ts'

const ev = sampleEvidence()
const corpus = corpusOf(ev)

const good = {
  who: [
    { fact: 'Asha Menon is the co-founder and CEO of Ledgerly', source_id: 't1' },
    { fact: 'Asha built payments infrastructure at a large bank before starting Ledgerly', source_id: 'b1' },
    { fact: 'She writes short, direct emails', source_id: 'b1' },
    { fact: 'Asha built payments infrastructure at a bank', source_id: 'b1' },
  ],
  company: 'Ledgerly reads GST invoices and keeps the books up to date for small retailers in India.',
  they_want: [
    { point: 'Whether you can work with Python and PostgreSQL', ask: 'Which Python and PostgreSQL work have you done on a real project?', source_id: 'j1' },
    { point: 'Whether you have used PostgreSQL on a real project', ask: 'Where have you used PostgreSQL before?', source_id: 'j1' },
    { point: 'Whether you can work on invoices and accounting data', ask: 'How would you handle messy invoice data?', source_id: 'c2' },
  ],
  stories: [{ line_id: 'L1', angle: 'Start with the report time going from 40s to 9s, then say how the Postgres caching worked.' }, { line_id: 'L3', angle: 'Say who used the price alerts and how you built them in Python.' }, { line_id: 'L4', angle: 'Explain what you built with React.' }],
  questions: [
    { question: 'How do you read GST invoices that arrive in different formats?', source_id: 'c2' },
    { question: 'What does a Backend Engineer Intern own in the first month?', source_id: 'j1' },
    { question: 'What did you learn building payments infrastructure that you use at Ledgerly?', source_id: 'b1' },
    { question: 'Which small shops in India are your first customers?', source_id: 'c1' },
    { question: 'What would make Thursday afternoon a good call for you?', source_id: 'p1' },
  ],
  avoid: ['Do not write long answers, since Asha prefers short and direct.', 'Do not claim Python experience you cannot show.', 'Do not ask about salary on a first call.'],
}

test('a brief built from the data passes whole, with sources resolved to their real text', () => {
  const { brief, problems } = verifyBrief(good, ev, 'x')
  assert.deepEqual(problems, [])
  assert.equal(brief.who.length, 3, 'a paraphrase of a fact already kept is not kept twice')
  assert.equal(brief.who[0].source, 'Founder title')
  assert.match(brief.who[1].quote, /payments infrastructure/)
  assert.equal(brief.stories[0].line, 'Cut report generation time from 40s to 9s by caching Postgres queries')
  assert.equal(brief.stories[0].entry, 'Backend intern at Zoho')
  assert.equal(brief.questions.length, 5)
})

test('anything that names a thing the data does not hold is dropped, with the reason', () => {
  const bad = {
    ...good,
    who: [
      { fact: 'Asha previously led engineering at Razorpay', source_id: 'b1' },
      { fact: 'Ledgerly raised $4 million in seed funding', source_id: 'c1' },
      { fact: 'Asha is the CEO of Ledgerly', source_id: 'zz9' },
      { fact: 'Asha built payments infrastructure at a large bank', source_id: 'c1' },
      { fact: 'Asha is the co-founder and CEO of Ledgerly', source_id: 't1' },
    ],
    company: 'Ledgerly runs a blockchain ledger for logistics companies across Southeast Asia',
  }
  const { brief, problems } = verifyBrief(bad, ev, 'x')
  assert.deepEqual(brief.who.map((w) => w.source), ['Founder title'])
  assert.equal(brief.company, '')
  const text = problems.join('\n')
  assert.match(text, /Razorpay/)
  assert.match(text, /number not in the data|names something not in the data/)
  assert.match(text, /does not exist/)
  assert.match(text, /not about the source/)
  assert.match(text, /blockchain/)
})

test('a story must point at a real resume line, and each project or job is used once', () => {
  const { brief, problems } = verifyBrief({ ...good, stories: [{ line_id: 'L1', angle: 'Tell the caching story.' }, { line_id: 'L2', angle: 'Tell the testing story.' }, { line_id: 'L99', angle: 'Tell a made up story.' }, { line_id: 'L3', angle: 'Tell the price alert story.' }] }, ev, 'x')
  assert.deepEqual(brief.stories.map((s) => s.entry), ['Backend intern at Zoho', 'Project: Mandi Price Watch'])
  assert.match(problems.join('\n'), /already used/)
  assert.match(problems.join('\n'), /does not exist/)
})

test('a question that could be asked of any company is rejected', () => {
  const { brief, problems } = verifyBrief({ ...good, questions: [
    { question: 'What is the company culture like?', source_id: 'c2' },
    { question: 'Where do you see the company in five years?', source_id: 'c1' },
    { question: 'How does Ledgerly keep the books up to date when invoices change?', source_id: 'c2' },
    { question: 'Tell me about the invoices', source_id: 'c2' },
  ] }, ev, 'x')
  assert.deepEqual(brief.questions.map((q) => q.source), ['Company page'])
  assert.equal(problems.filter((p) => /generic/.test(p)).length, 2)
  assert.match(problems.join('\n'), /not a question/)
})

test('links, placeholders and over-long text are rejected', () => {
  for (const text of ['Ask about Ledgerly at https://ledgerly.example/careers?', 'Ask [Name] about Ledgerly invoices?', `Ask about ${'Ledgerly invoices '.repeat(30)}?`]) {
    assert.ok(problemWith(text, corpus, { fact: false, max: 40, question: true }), text)
  }
  assert.equal(problemWith('How does Ledgerly read GST invoices?', corpus, { fact: false, max: 40, question: true }), null)
})

test('unsupported finds names, numbers and uncommon words, and ignores sentence starts and small numbers', () => {
  assert.deepEqual(unsupported('Asha started Ledgerly and uses Kubernetes at Stripe.', corpus).names, ['Kubernetes', 'Stripe'])
  assert.deepEqual(unsupported('Ledgerly has 450 shops and 3 founders', corpus).numbers, ['450'])
  assert.deepEqual(unsupported('Ledgerly reads GST invoices for small retailers', corpus).words, [])
  assert.deepEqual(unsupported('Ledgerly uses blockchain consensus', corpus).words, ['blockchain', 'consensus'])
  assert.deepEqual(unsupported('Cutting report time from 40s to 9s', corpus).numbers, [])
})

test('shares needs one meaningful word in common, not just filler', () => {
  assert.ok(shares('How does Ledgerly read invoices?', 'Ledgerly reads GST invoices'))
  assert.ok(!shares('What is your culture like?', 'Ledgerly reads GST invoices'))
  assert.ok(!shares('Are you hiring this year?', 'Open role: Backend Engineer Intern'))
})

test('a later attempt fills what is missing without replacing or exceeding what passed', () => {
  const first = verifyBrief({ ...good, who: good.who.slice(0, 1), questions: good.questions.slice(0, 2), company: '' }, ev, 'x').brief
  assert.equal(isComplete(first), false)
  assert.deepEqual(missing(first), { who: 2, they_want: 0, stories: 0, questions: 3, avoid: 0 })
  const second = verifyBrief(good, ev, 'x').brief
  const merged = merge(first, second)
  assert.equal(merged.who[0].fact, first.who[0].fact)
  assert.equal(merged.questions.length, 5)
  assert.equal(merged.stories.length, 3)
  assert.ok(merged.company)
})

test('notes tell the student what is thin and why', () => {
  const thin = sampleEvidence({ jobs: [], reply: '', resume: null })
  const brief = verifyBrief({ ...good, stories: [] }, thin, '').brief
  const notes = notesFor(brief, thin, false).join(' ')
  assert.match(notes, /haven’t saved their reply/)
  assert.match(notes, /No open roles/)
  assert.match(notes, /no stories/)
  assert.deepEqual(notesFor(verifyBrief(good, ev, 'x').brief, ev, true), [])
})

test('the evidence lists real resume lines under their projects and jobs, and nothing else', () => {
  assert.deepEqual(entries(ev), ['Backend intern at Zoho', 'Project: Mandi Price Watch', 'Project: Chess Clock'])
  const text = render(ev)
  assert.match(text, /\[L3\] Scrapes daily crop prices/)
  assert.match(text, /\[p1\] Their reply/)
  assert.doesNotMatch(text, /Razorpay/)
})

test('notes for the clipboard hold every section in order', () => {
  const text = briefAsNotes(verifyBrief(good, ev, 'x').brief, { founder: 'Asha Menon', company: 'Ledgerly' })
  const order = ['Call with Asha Menon, Ledgerly', 'WHO YOU ARE TALKING TO', 'WHAT THE COMPANY DOES', 'WHAT THEY WANT TO LEARN ABOUT YOU', 'YOUR THREE STORIES', 'QUESTIONS TO ASK THEM', 'WHAT TO AVOID']
  const at = order.map((heading) => text.indexOf(heading))
  assert.ok(at.every((n, i) => n >= 0 && (i === 0 || n > at[i - 1])), JSON.stringify(at))
  assert.match(text, /1\. Backend intern at Zoho: "Cut report generation time/)
  assert.equal(briefAsNotes({ who: [], company: '', they_want: [], stories: [], questions: [], avoid: [], notes: [] }, { founder: 'A', company: 'B' }), 'Call with A, B')
})
