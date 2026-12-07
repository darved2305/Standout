/**
 * Live tests for contact limits and opt-out, against the deployed project:
 * real Auth, Postgres, row-level security, the opt-out, draft-email and
 * send-test functions. They need ../supabase/.env.test and run with:
 *
 *   node --test tests/contact.live.test.mjs
 *
 * A throwaway company with two founders and four throwaway students are
 * created and deleted at the end, along with every opt-out the tests add.
 * Nothing is sent to anyone: the refusals under test happen before any email
 * provider is called.
 */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { emptyResume } from '../../supabase/functions/_shared/resume/schema.ts'

const env = Object.fromEntries(readFileSync(new URL('../../supabase/.env.test', import.meta.url), 'utf8')
  .split('\n').filter((line) => line.includes('=')).map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim()]))
const url = env.STANDOUT_SUPABASE_URL
const origin = 'http://localhost:5173'
const admin = createClient(url, env.STANDOUT_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
const anon = createClient(url, env.STANDOUT_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })

const tag = randomUUID().slice(0, 8)
const domain = `standout-test-${tag}.example.com`
const students = []
const suppressionValues = []
let startup
let busy // the founder three students have written to
let quiet // a second founder at the same company, with no address on file
const addresses = { busy: `ceo.${tag}@${domain}` }

async function makeStudent(label) {
  const email = `standout-contact-${label}-${tag}@example.com`
  const password = `test ${randomUUID()} passphrase`
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: `Test ${label}` } })
  assert.ifError(error)
  const client = createClient(url, env.STANDOUT_PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
  const signIn = await client.auth.signInWithPassword({ email, password })
  assert.ifError(signIn.error)
  const student = { id: data.user.id, email, client, token: signIn.data.session.access_token }
  students.push(student)
  return student
}

async function completeProfile(student) {
  const resume = emptyResume()
  resume.basics = { ...resume.basics, name: 'Riya Sharma', location: 'Pune, Maharashtra' }
  const step = async (n, rev, values) => {
    const { data, error } = await student.client.rpc('save_candidate_profile_step', { p_step: n, p_expected_revision: rev, p_values: values }).single()
    assert.ifError(error)
    return data
  }
  let p = await step(1, 0, { resume_document_id: null })
  p = await step(2, p.revision, { display_name: 'Riya Sharma', education_stage: 'undergraduate', background: '', resume })
  p = await step(3, p.revision, { opportunities: ['internship'], interests: ['engineering'], direction: 'fintech' })
  assert.ok(p.completed_at)
}

async function call(name, body, { token, from = origin, raw, method = 'POST' } = {}) {
  const response = await fetch(`${url}/functions/v1/${name}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(from ? { origin: from } : {}), apikey: env.STANDOUT_PUBLISHABLE_KEY },
    ...(method === 'POST' ? { body: raw ?? JSON.stringify(body) } : {}),
  })
  return { status: response.status, json: await response.json().catch(() => null) }
}

const stateOf = async (student, founderId) => {
  const { data, error } = await student.client.rpc('contact_state', { p_founder_ids: [founderId] })
  assert.ifError(error)
  return data[0]
}

before(async () => {
  await admin.from('rate_limit_buckets').delete().like('key', 'opt-out:caller:%')
  const company = await admin.from('startups').insert({ source: 'curated', source_id: `contact-test-${tag}`, slug: `contact-test-${tag}`, name: `Contact Test ${tag}`, status: 'active', domain }).select('id').single()
  assert.ifError(company.error)
  startup = company.data
  const founders = await admin.from('startup_founders').insert([
    { startup_id: startup.id, source_id: `a-${tag}`, full_name: 'Busy Founder' },
    { startup_id: startup.id, source_id: `b-${tag}`, full_name: 'Quiet Founder' },
  ]).select('id, full_name')
  assert.ifError(founders.error)
  busy = founders.data.find((f) => f.full_name === 'Busy Founder')
  quiet = founders.data.find((f) => f.full_name === 'Quiet Founder')
  const email = await admin.from('founder_emails').insert({ founder_id: busy.id, email: addresses.busy, status: 'verified', confidence: 0.9, method: 'published', is_best: true })
  assert.ifError(email.error)
  for (const label of ['a', 'b', 'c', 'd']) await makeStudent(label)
  await completeProfile(students[3])
})

after(async () => {
  for (const value of suppressionValues) await admin.from('contact_suppressions').delete().eq('value', value)
  await admin.from('contact_suppressions').delete().eq('value', domain)
  for (const student of students) await admin.auth.admin.deleteUser(student.id)
  if (startup) await admin.from('startups').delete().eq('id', startup.id)
})

test('the limits are one row of settings that anyone can read', async () => {
  const { data, error } = await anon.from('contact_limits').select('max_students, window_days')
  assert.ifError(error)
  assert.deepEqual(data, [{ max_students: 3, window_days: 30 }])
  const write = await anon.from('contact_limits').update({ max_students: 50 }).eq('id', true)
  assert.ok(write.error)
})

test('a student cannot read the log or the opt-out list, and the state shows counts only', async () => {
  const [, , , d] = students
  for (const table of ['contact_log', 'contact_suppressions']) {
    const { data, error } = await d.client.from(table).select('*')
    assert.ok(error || data.length === 0, `${table} should not be readable`)
  }
  const internal = await d.client.rpc('contact_state_for', { p_user: students[0].id, p_founder_ids: [busy.id] })
  assert.ok(internal.error, 'the internal function is not callable by students')
  const state = await stateOf(d, busy.id)
  assert.deepEqual(Object.keys(state).sort(), ['founder_id', 'max_students', 'mine', 'opens_at', 'others', 'students', 'suppressed', 'window_days'])
  assert.deepEqual({ students: state.students, suppressed: state.suppressed, mine: state.mine, others: state.others }, { students: 0, suppressed: false, mine: false, others: 1 })
})

test('three students fill a founder; the fourth is refused by draft-email, by send-test and by the database', async () => {
  const [a, b, c, d] = students
  const draft = await admin.from('outreach').insert({ user_id: d.id, startup_id: startup.id, founder_id: busy.id, subject: 'Hello there', body: 'A message with more than twenty characters in it.' }).select('id').single()
  assert.ifError(draft.error)
  for (const student of [a, b, c]) {
    const sent = await admin.from('outreach').insert({ user_id: student.id, startup_id: startup.id, founder_id: busy.id, stage: 'sent', test_sent_at: new Date().toISOString() })
    assert.ifError(sent.error)
  }
  const state = await stateOf(d, busy.id)
  assert.equal(state.students, 3)
  assert.equal(state.mine, false)
  const opens = new Date(state.opens_at).getTime() - Date.now()
  assert.ok(opens > 29 * 86400_000 && opens <= 30 * 86400_000, 'a spot opens 30 days after the oldest write')
  assert.equal((await stateOf(a, busy.id)).mine, true)

  const refusedDraft = await call('draft-email', { founder_id: busy.id, regenerate: true }, { token: d.token })
  assert.equal(refusedDraft.status, 409)
  assert.equal(refusedDraft.json.error.code, 'at_limit')
  assert.match(refusedDraft.json.error.message, /^Three students have already written to this founder in the last 30 days\. Try again after \d{1,2} \w{3}( \d{4})?, or write to another founder at Contact Test /)
  assert.doesNotMatch(JSON.stringify(refusedDraft.json), new RegExp(`${a.id}|${b.id}|${c.id}|standout-contact-`))

  const refusedSend = await call('send-test', { outreach_id: draft.data.id }, { token: d.token })
  assert.equal(refusedSend.status, 409)
  assert.equal(refusedSend.json.error.code, 'at_limit')

  const viaBrowser = await d.client.from('outreach').insert({ startup_id: startup.id, founder_id: busy.id })
  assert.equal(viaBrowser.error?.hint, 'at_limit')

  const other = await call('draft-email', { founder_id: quiet.id }, { token: d.token })
  assert.notEqual(other.json?.error?.code, 'at_limit', 'another founder at the same company is still open')
  assert.equal(other.status, 200)
  await admin.from('outreach').delete().eq('user_id', d.id).eq('founder_id', quiet.id)
})

test('deleting a sent outreach does not free the spot', async () => {
  const [a, , , d] = students
  await admin.from('outreach').delete().eq('user_id', a.id).eq('founder_id', busy.id)
  assert.equal((await stateOf(d, busy.id)).students, 3)
})

test('opt-out takes bad input and bad callers seriously', async () => {
  assert.equal((await call('opt-out', null, { raw: 'not json' })).status, 400)
  assert.equal((await call('opt-out', null, { method: 'GET' })).status, 405)
  assert.equal((await call('opt-out', { email: 'a@b.com' }, { from: 'https://evil.example' })).status, 403)
  assert.equal((await call('opt-out', { email: 'a@b.com', extra: 1 })).json.error.code, 'invalid_request')
  assert.equal((await call('opt-out', { email: 12 })).json.error.code, 'invalid_request')
  const bad = await call('opt-out', { email: 'two@a.com, three@b.com' })
  assert.equal(bad.status, 400)
  assert.equal(bad.json.error.code, 'invalid_email')
})

test('an opt-out takes effect at once, and the answer does not reveal whether we knew the address', async () => {
  const [, , , d] = students
  const known = await call('opt-out', { email: `  CEO.${tag}+cold@${domain.toUpperCase()} ` })
  suppressionValues.push(addresses.busy)
  const unknownAddress = `nobody-${tag}@standout-unknown-${tag}.example.com`
  const unknown = await call('opt-out', { email: unknownAddress })
  suppressionValues.push(unknownAddress)
  assert.equal(known.status, 200)
  assert.deepEqual(known.json, unknown.json)
  assert.deepEqual(known.json, { ok: true, whole_domain: false, shared_domain: false })
  assert.equal((await stateOf(d, busy.id)).suppressed, true)
  assert.equal((await stateOf(d, quiet.id)).suppressed, false, 'an address opt-out covers that founder only')

  const refusedDraft = await call('draft-email', { founder_id: busy.id, regenerate: true }, { token: d.token })
  assert.equal(refusedDraft.status, 403)
  assert.deepEqual([refusedDraft.json.error.code, refusedDraft.json.error.message], ['opted_out', 'This founder asked not to be contacted.'])
  const mine = await admin.from('outreach').select('id').eq('user_id', d.id).eq('founder_id', busy.id).single()
  const refusedSend = await call('send-test', { outreach_id: mine.data.id }, { token: d.token })
  assert.equal(refusedSend.status, 403)
  assert.equal(refusedSend.json.error.code, 'opted_out')
})

test('opting out a whole company domain covers every founder there, but never a shared mail provider', async () => {
  const [, , , d] = students
  const whole = await call('opt-out', { email: `someone@${domain}`, whole_domain: true })
  suppressionValues.push(`someone@${domain}`)
  assert.deepEqual(whole.json, { ok: true, whole_domain: true, shared_domain: false })
  assert.equal((await stateOf(d, quiet.id)).suppressed, true, 'the company domain covers a founder with no address on file')
  const refused = await call('draft-email', { founder_id: quiet.id }, { token: d.token })
  assert.equal(refused.status, 403)

  const shared = `standout-test-${tag}@gmail.com`
  const gmail = await call('opt-out', { email: shared, whole_domain: true })
  suppressionValues.push(shared)
  assert.deepEqual(gmail.json, { ok: true, whole_domain: false, shared_domain: true })
  const { data } = await admin.from('contact_suppressions').select('kind, value').eq('value', 'gmail.com')
  assert.deepEqual(data, [])
})

test('opt-out requests are rate limited per caller', async () => {
  const results = []
  for (let i = 0; i < 4; i++) results.push((await call('opt-out', { email: 'x@y.com' })).status)
  assert.ok(results.includes(429), `expected a 429 in ${results}`)
  await admin.from('contact_suppressions').delete().eq('value', 'x@y.com')
})

test('the summary behind the Data page counts opt-outs and founders at the limit', async () => {
  const { data, error } = await students[3].client.rpc('contact_summary').single()
  assert.ifError(error)
  assert.ok(data.emails >= 2 && data.domains >= 1 && data.founders_at_limit >= 1 && data.founders_suppressed >= 2)
  assert.equal(data.max_students, 3)
  assert.equal(data.window_days, 30)
})
