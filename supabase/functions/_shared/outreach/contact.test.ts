import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contactMessage, contactStatus, domainOf, isSharedDomain, normaliseEmail, spotsText, suppressionsFor, type ContactState } from './contact.ts'

const state = (over: Partial<ContactState> = {}): ContactState => ({ founder_id: 'f', suppressed: false, students: 0, max_students: 3, window_days: 30, mine: false, opens_at: null, others: 0, ...over })
const now = new Date('2027-01-01T06:00:00Z')
type Full = Extract<ReturnType<typeof contactStatus>, { kind: 'full' }>

test('a founder is open until the limit is reached, and students already counted stay open', () => {
  assert.deepEqual(contactStatus(state({ students: 2 })), { kind: 'open', used: 2, max: 3, days: 30 })
  assert.equal(contactStatus(state({ students: 3 })).kind, 'full')
  assert.equal(contactStatus(state({ students: 3, mine: true })).kind, 'open')
  assert.equal(contactStatus(state({ students: 1, max_students: 1 })).kind, 'full')
})

test('an opt-out beats every other state', () => {
  assert.equal(contactStatus(state({ suppressed: true, mine: true })).kind, 'opted_out')
})

test('the notices say what happened, with the limit and date taken from the data', () => {
  const full = contactStatus(state({ students: 3, opens_at: '2027-01-03T10:00:00Z', others: 2 })) as Full
  assert.equal(contactMessage(full, 'Acme', now), 'Three students have already written to this founder in the last 30 days. Try again after 3 Jan, or write to another founder at Acme.')
  assert.equal(contactMessage({ ...full, others: 0 }, 'Acme', now), 'Three students have already written to this founder in the last 30 days. Try again after 3 Jan.')
  assert.equal(contactMessage({ ...full, opensAt: null, others: 0 }, null, now), 'Three students have already written to this founder in the last 30 days. Try again later.')
  assert.match(contactMessage({ ...full, max: 12, days: 7, opensAt: new Date('2028-02-01T00:00:00Z'), others: 0 }, null, now), /^12 students .* last 7 days\. Try again after 1 Feb 2028\.$/)
  assert.equal(contactMessage({ kind: 'opted_out' }), 'This founder asked not to be contacted.')
})

test('a day is read in India time', () => {
  const full: Full = { kind: 'full', opensAt: new Date('2027-01-02T20:00:00Z'), max: 3, days: 30, others: 0 }
  assert.match(contactMessage(full, null, now), /after 3 Jan\./)
})

test('the spots count shows only once someone has written', () => {
  assert.equal(spotsText({ kind: 'open', used: 0, max: 3, days: 30 }), null)
  assert.equal(spotsText({ kind: 'open', used: 2, max: 3, days: 30 }), '2 of 3 spots used in the last 30 days')
})

test('addresses are cleaned the same way every time', () => {
  assert.equal(normaliseEmail('  Asha.Rao@Acme.IN '), 'asha.rao@acme.in')
  assert.equal(normaliseEmail('mailto:asha@acme.in'), 'asha@acme.in')
  assert.equal(normaliseEmail('<asha@acme.in>'), 'asha@acme.in')
  assert.equal(normaliseEmail('asha+cold@acme.in'), 'asha@acme.in')
  assert.equal(normaliseEmail('ａｓｈａ@acme.in'), 'asha@acme.in')
  assert.equal(normaliseEmail('asha@mail.acme.co.in'), 'asha@mail.acme.co.in')
})

test('anything that is not one plain address is refused', () => {
  for (const bad of ['', 'asha', '@acme.in', 'asha@', 'asha@acme', 'a b@acme.in', 'a@b@acme.in', 'asha@acme.in, ceo@acme.in', 'asha@acme.in\nbcc:x@y.com', 'asha@-.in', `${'a'.repeat(65)}@acme.in`, 'asha@acme.i', '+tag@acme.in']) {
    assert.equal(normaliseEmail(bad), null, JSON.stringify(bad))
  }
})

test('a whole domain is added only for a company domain, never for a shared one', () => {
  assert.deepEqual(suppressionsFor('asha@acme.in', false), [{ kind: 'email', value: 'asha@acme.in' }])
  assert.deepEqual(suppressionsFor('asha@acme.in', true), [{ kind: 'email', value: 'asha@acme.in' }, { kind: 'domain', value: 'acme.in' }])
  assert.deepEqual(suppressionsFor('asha@gmail.com', true), [{ kind: 'email', value: 'asha@gmail.com' }])
  assert.deepEqual(suppressionsFor('asha@co.in', true), [{ kind: 'email', value: 'asha@co.in' }])
  assert.equal(isSharedDomain('acme.co.in'), false)
  assert.equal(domainOf('asha@acme.in'), 'acme.in')
})
