/**
 * Live tests for drafting and test-sending, against the deployed project:
 * real Auth, Postgres, row-level security, the draft-email and send-test
 * functions and real model calls. They need ../supabase/.env.test and run with:
 *
 *   node --test tests/outreach.live.test.mjs
 *
 * Two throwaway students are created and deleted at the end. No email is ever
 * sent to a founder: the send path can only reach the student's own inbox, and
 * these tests stop before the email provider unless it is configured.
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

const students = []
let founder // { id, startup_id, full_name }
let openFounder // a founder with an open role
let blocked // a founder whose best email is not sendable

async function makeStudent(label) {
  const email = `standout-outreach-${label}-${randomUUID().slice(0, 8)}@example.com`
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
  resume.education = [{ id: 'e1', institution: 'Vishwakarma Institute of Technology', degree: 'B.Tech', field: 'Electronics', start: null, end: null, grade: null, location: null, details: [] }]
  resume.projects = [{ id: 'p1', name: 'Mandi Price Watch', role: null, url: null, technologies: ['Python', 'FastAPI'], highlights: ['Sent SMS alerts to 1,200 farmers'], start: null, end: null }]
  resume.skills = [{ id: 's1', category: null, items: ['Python', 'Go'] }]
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

async function call(name, body, { token, from = origin, raw } = {}) {
  const response = await fetch(`${url}/functions/v1/${name}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(from ? { origin: from } : {}), apikey: env.STANDOUT_PUBLISHABLE_KEY },
    body: raw ?? JSON.stringify(body),
  })
  return { status: response.status, json: await response.json().catch(() => null), headers: response.headers }
}

before(async () => {
  const pick = async (status, hasJob) => {
    const { data, error } = await admin.from('founder_emails').select('founder_id, startup_founders!inner(id, startup_id, full_name, is_active, startups!inner(status, is_hiring))')
      .eq('is_best', true).eq('status', status).limit(300)
    assert.ifError(error)
    const rows = data.filter((row) => row.startup_founders.is_active && row.startup_founders.startups.status === 'active' && (!hasJob || row.startup_founders.startups.is_hiring))
    assert.ok(rows.length, `no ${status} founder found; run supabase/pipeline/emails.ts first`)
    const f = rows[0].startup_founders
    return { id: f.id, startup_id: f.startup_id, full_name: f.full_name }
  }
  founder = await pick('verified', false)
  openFounder = await pick('verified', true)
  blocked = await pick('invalid', false)
  await makeStudent('a')
  await makeStudent('b')
  await completeProfile(students[0])
})

after(async () => {
  for (const student of students) await admin.auth.admin.deleteUser(student.id)
})

test('requests without a valid user, from another site, or malformed are refused', async () => {
  for (const name of ['draft-email', 'send-test']) {
    assert.equal((await call(name, {}, {})).status, 401)
    assert.equal((await call(name, {}, { token: 'not.a.jwt' })).status, 401)
    const foreign = await call(name, {}, { token: students[0].token, from: 'https://evil.example' })
    assert.equal(foreign.status, 403)
    assert.equal(foreign.headers.get('access-control-allow-origin'), null)
    assert.equal((await call(name, null, { token: students[0].token, raw: '{nope' })).json.error.code, 'invalid_request')
    assert.equal((await call(name, { founder_id: 'x', outreach_id: 'x' }, { token: students[0].token })).json.error.code, 'invalid_request')
    assert.equal((await call(name, { founder_id: randomUUID(), outreach_id: randomUUID(), surprise: 1 }, { token: students[0].token })).json.error.code, 'invalid_request')
  }
  assert.equal((await fetch(`${url}/functions/v1/draft-email`, { method: 'GET', headers: { origin, authorization: `Bearer ${students[0].token}` } })).status, 405)
})

test('a student without a finished profile cannot draft', async () => {
  const fresh = await makeStudent('fresh')
  const result = await call('draft-email', { founder_id: founder.id }, { token: fresh.token })
  assert.equal(result.status, 422)
  assert.equal(result.json.error.code, 'profile_incomplete')
})

test('unknown founders and foreign roles are not found', async () => {
  assert.equal((await call('draft-email', { founder_id: randomUUID() }, { token: students[0].token })).status, 404)
  assert.equal((await call('draft-email', { founder_id: founder.id, job_id: randomUUID() }, { token: students[0].token })).status, 404)
})

let drafted

test('drafting writes a grounded email, saves it with its facts, and repeating it reuses the draft', async () => {
  const result = await call('draft-email', { founder_id: openFounder.id }, { token: students[0].token })
  assert.equal(result.status, 200, JSON.stringify(result.json))
  drafted = result.json.outreach
  const first = openFounder.full_name.trim().split(/\s+/)[0]
  assert.match(drafted.body, new RegExp(`^Hi ${first}`))
  assert.ok(drafted.subject.length > 0 && drafted.subject.length <= 200)
  assert.ok(['model', 'template'].includes(drafted.drafted_by))
  assert.ok(Array.isArray(drafted.facts) && drafted.facts.length > 0)
  assert.equal(drafted.stage, 'draft')
  assert.equal(drafted.to_status, 'verified')
  assert.equal(drafted.user_id, students[0].id)
  assert.doesNotMatch(drafted.body, /[\[\]{}<>]/)
  const again = await call('draft-email', { founder_id: openFounder.id }, { token: students[0].token })
  assert.equal(again.json.reused, true)
  assert.equal(again.json.outreach.id, drafted.id)
  assert.equal(again.json.outreach.body, drafted.body)
})

test('the student sees their draft; another student sees nothing and cannot touch it', async () => {
  const { data } = await students[0].client.from('outreach').select('id, body').eq('id', drafted.id)
  assert.equal(data.length, 1)
  const other = await students[1].client.from('outreach').select('id').eq('id', drafted.id)
  assert.deepEqual(other.data, [])
  await students[1].client.from('outreach').update({ body: 'hijacked' }).eq('id', drafted.id)
  await students[1].client.from('outreach').delete().eq('id', drafted.id)
  const { data: row } = await admin.from('outreach').select('body').eq('id', drafted.id).single()
  assert.equal(row.body, drafted.body)
  assert.equal((await call('send-test', { outreach_id: drafted.id }, { token: students[1].token })).status, 404)
})

test('the browser cannot mark a draft sent, set the recipient, or write as someone else', async () => {
  const c = students[0].client
  assert.ok((await c.from('outreach').update({ stage: 'sent' }).eq('id', drafted.id)).error)
  assert.ok((await c.from('outreach').update({ stage: 'replied' }).eq('id', drafted.id)).error)
  assert.ok((await c.from('outreach').update({ to_email: 'founder@example.com' }).eq('id', drafted.id)).error)
  assert.ok((await c.from('outreach').update({ test_sent_at: new Date().toISOString() }).eq('id', drafted.id)).error)
  assert.ok((await c.from('outreach').insert({ user_id: students[1].id, startup_id: founder.startup_id, founder_id: founder.id })).error)
  assert.ok((await c.from('outreach').insert({ startup_id: openFounder.startup_id, founder_id: founder.id === openFounder.id ? blocked.id : founder.id })).error, 'founder must belong to the startup')
  const edit = await c.from('outreach').update({ subject: 'My own subject', body: 'Hi there, this is my own edit of the draft, written by me.' }).eq('id', drafted.id).select('subject').single()
  assert.equal(edit.data.subject, 'My own subject')
})

test('sending is refused for blocked addresses, empty drafts and a missing provider, and never reaches a founder', async () => {
  const bad = await call('draft-email', { founder_id: blocked.id }, { token: students[0].token })
  assert.equal(bad.status, 200)
  const refused = await call('send-test', { outreach_id: bad.json.outreach.id }, { token: students[0].token })
  assert.equal(refused.status, 422)
  assert.equal(refused.json.error.code, 'email_blocked')

  await students[0].client.from('outreach').update({ body: 'too short' }).eq('id', drafted.id)
  assert.equal((await call('send-test', { outreach_id: drafted.id }, { token: students[0].token })).json.error.code, 'draft_empty')
  await students[0].client.from('outreach').update({ body: 'Hi there, this is a long enough body for the send check to pass.' }).eq('id', drafted.id)

  const sent = await call('send-test', { outreach_id: drafted.id }, { token: students[0].token })
  if (sent.status === 200) {
    // Provider configured: the only recipient is the student.
    assert.equal(sent.json.sent_to, students[0].email)
    assert.equal(sent.json.outreach.stage, 'sent')
    assert.ok(sent.json.outreach.test_sent_at)
    assert.equal(sent.json.outreach.test_send_count, 1)
    const frozen = await students[0].client.from('outreach').update({ body: 'edited after sending, which should not be possible' }).eq('id', drafted.id)
    assert.ok(frozen.error, 'a sent email can no longer be edited')
  } else {
    assert.ok([502, 503].includes(sent.status), JSON.stringify(sent.json))
    const { data: row } = await admin.from('outreach').select('stage, test_sent_at').eq('id', drafted.id).single()
    assert.equal(row.stage, 'draft', 'a failed send leaves the draft untouched')
    assert.equal(row.test_sent_at, null)
  }
})

test('a sent draft can move through the pipeline, a draft cannot skip ahead', async () => {
  const { data: row } = await admin.from('outreach').select('stage').eq('id', drafted.id).single()
  if (row.stage !== 'sent') return // provider not configured: covered by the previous test and the database tests
  const c = students[0].client
  const replied = await c.from('outreach').update({ stage: 'replied', reply_text: 'Happy to chat Thursday', next_action: 'Pick a time', next_action_due: new Date(Date.now() + 2 * 86400e3).toISOString().slice(0, 10) }).eq('id', drafted.id).select('stage').single()
  assert.equal(replied.data.stage, 'replied')
})

test('regenerating replaces only an unsent draft', async () => {
  const fresh = await call('draft-email', { founder_id: founder.id }, { token: students[0].token })
  assert.equal(fresh.status, 200)
  const redo = await call('draft-email', { founder_id: founder.id, regenerate: true, tone: 'crisp' }, { token: students[0].token })
  assert.equal(redo.status, 200)
  assert.equal(redo.json.reused, false)
  assert.equal(redo.json.outreach.id, fresh.json.outreach.id)
})

test('deleting the account removes the outreach', async () => {
  const gone = await makeStudent('gone')
  await completeProfile(gone)
  const result = await call('draft-email', { founder_id: founder.id }, { token: gone.token })
  assert.equal(result.status, 200)
  await admin.auth.admin.deleteUser(gone.id)
  const { data } = await admin.from('outreach').select('id').eq('user_id', gone.id)
  assert.deepEqual(data, [])
})
