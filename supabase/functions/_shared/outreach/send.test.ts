import assert from 'node:assert/strict'
import { test } from 'node:test'
import { assertSelfOnly, buildTestMessage, sendDecision } from './send.ts'

const input = { userEmail: 'riya@example.com', founderName: 'Neerav Jain', founderEmail: 'neerav@cityfurnish.com', status: 'verified' as const, subject: 'Backend role', body: 'Hi Neerav,\r\nhello' }

test('a test message goes only to the student and names the founder only in text', () => {
  const m = buildTestMessage(input)
  assert.deepEqual(m.to, ['riya@example.com'])
  assert.equal(m.subject, '[TEST → Neerav Jain] Backend role')
  assert.match(m.text, /would have gone to Neerav Jain <neerav@cityfurnish.com> \(address status: verified\)/)
  assert.doesNotMatch(m.text, /\r/)
  assertSelfOnly(m, 'riya@example.com')
})

test('the message ends with a way for the founder to opt out, when the app address is known', () => {
  assert.match(buildTestMessage({ ...input, optOutUrl: 'https://standout.example/opt-out' }).text, /\n--\nDon’t want emails like this\? Opt out: https:\/\/standout\.example\/opt-out$/)
  assert.doesNotMatch(buildTestMessage(input).text, /Opt out/)
})

test('header injection through names and subjects is flattened', () => {
  const m = buildTestMessage({ ...input, founderName: 'Evil\r\nBcc: ceo@x.com', subject: 'Hi\nBcc: boss@x.com' })
  assert.doesNotMatch(m.subject, /[\r\n]/)
  assert.deepEqual(m.to, ['riya@example.com'])
  assert.ok(m.subject.length <= 200)
})

test('self-only refuses any other recipient, hidden copy, or an empty list', () => {
  assert.throws(() => assertSelfOnly({ to: ['neerav@cityfurnish.com'] }, 'riya@example.com'))
  assert.throws(() => assertSelfOnly({ to: ['riya@example.com'], bcc: ['neerav@cityfurnish.com'] }, 'riya@example.com'))
  assert.throws(() => assertSelfOnly({ to: ['riya@example.com', 'neerav@cityfurnish.com'] }, 'riya@example.com'))
  assert.throws(() => assertSelfOnly({ to: [] }, 'riya@example.com'))
  assert.doesNotThrow(() => assertSelfOnly({ to: [' Riya@Example.com '] }, 'riya@example.com'))
})

test('send decisions follow the policy', () => {
  assert.deepEqual(sendDecision('verified', false), { ok: true })
  assert.deepEqual(sendDecision('likely', false), { ok: true })
  assert.equal((sendDecision('risky', false) as { code: string }).code, 'confirm_risky')
  assert.deepEqual(sendDecision('risky', true), { ok: true })
  assert.equal((sendDecision('unknown', true) as { code: string }).code, 'email_blocked')
  assert.equal((sendDecision('invalid', true) as { code: string }).code, 'email_blocked')
  assert.equal((sendDecision(null, true) as { code: string }).code, 'no_email')
})
