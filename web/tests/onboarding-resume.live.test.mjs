/**
 * End-to-end onboarding in real Chrome against the real backend: the app on
 * http://localhost:5173 (started here if it isn't running), Supabase Auth,
 * Postgres, Storage, the resume-parse function and the models. No mocks.
 *
 *   node --test tests/onboarding-resume.live.test.mjs
 *
 * Needs ../supabase/.env.test (git-ignored) and the fixtures from
 * scripts/make-resume-fixtures.mjs.
 */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { after, before, test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright-core'

const env = Object.fromEntries(readFileSync(new URL('../../supabase/.env.test', import.meta.url), 'utf8')
  .split('\n').filter((line) => line.includes('=')).map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim()]))
const app = 'http://localhost:5173'
const fixtures = new URL('./fixtures/resumes/', import.meta.url).pathname
const admin = createClient(env.STANDOUT_SUPABASE_URL, env.STANDOUT_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
const PARSE_TIMEOUT = 150_000

let server
let browser
const users = []

before(async () => {
  if (!(await fetch(app).then((r) => r.ok, () => false))) {
    server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', '5173', '--strictPort'], { stdio: 'ignore' })
    for (let i = 0; i < 100 && !(await fetch(app).then((r) => r.ok, () => false)); i++) await new Promise((r) => setTimeout(r, 100))
  }
  browser = await chromium.launch({ channel: 'chrome' })
})

after(async () => {
  await browser?.close()
  server?.kill()
  for (const id of users) await admin.auth.admin.deleteUser(id)
})

async function newStudent(t, viewport = { width: 1440, height: 900 }) {
  const email = `standout-e2e-${randomUUID().slice(0, 8)}@example.com`
  const password = `e2e ${randomUUID()} passphrase`
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: 'Test Student' } })
  assert.ifError(error)
  users.push(data.user.id)
  const context = await browser.newContext({ viewport })
  t.after(() => context.close())
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (failure) => errors.push(failure.message))
  page.on('console', (message) => { if (message.type() === 'error' && !/Failed to load resource/.test(message.text())) errors.push(message.text()) })
  t.after(() => assert.deepEqual(errors, [], 'no browser errors'))
  await page.goto(`${app}/login`)
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in with email' }).click()
  await page.waitForURL('**/app/onboarding/resume')
  return { page, userId: data.user.id }
}

async function upload(page, name) {
  await page.locator('input[type=file]').first().setInputFiles(fixtures + name)
}

async function savedProfile(userId) {
  const { data, error } = await admin.from('candidate_profiles').select('*').eq('user_id', userId).single()
  assert.ifError(error)
  return data
}

const shots = process.env.STANDOUT_SCREENSHOTS
const shot = (page, name) => shots ? page.screenshot({ path: `${shots}/${name}.png` }) : null
const overflow = (page) => page.evaluate(() => document.documentElement.scrollHeight - innerHeight)

test('a two-column PDF fills the profile, edits are saved, and onboarding completes', async (t) => {
  const { page, userId } = await newStudent(t)
  assert.equal(await overflow(page), 0, 'resume step fits the window')
  await shot(page, '1-resume')
  await upload(page, 'two-column.pdf')
  await page.getByText(/^Found .*role/).waitFor({ timeout: PARSE_TIMEOUT })
  await page.locator('aside').getByText('Figma').waitFor()
  await shot(page, '2-parsed')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()

  await page.waitForURL('**/app/onboarding/profile', { timeout: 15000 }).catch(async (failure) => {
    console.log('PAGE TEXT:', (await page.locator('main').innerText()).slice(0, 1500))
    throw failure
  })
  assert.equal(await page.getByLabel('What should we call you?').inputValue(), 'Test Student')
  for (const section of ['Experience', 'Education', 'Projects', 'Skills', 'Languages']) {
    await page.getByRole('button', { name: new RegExp(`^${section}`) }).waitFor()
  }
  assert.equal(await overflow(page), 0, 'profile step fits the window')
  await shot(page, '3-profile')
  await page.setViewportSize({ width: 1280, height: 720 })
  assert.equal(await overflow(page), 0, 'profile step with a full resume fits a 1280x720 window')
  await page.setViewportSize({ width: 1440, height: 900 })

  await page.getByRole('button', { name: /^Experience/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Experience' })
  await dialog.waitFor()
  assert.match(await dialog.getByLabel('Company or organisation').first().inputValue(), /Meesho/)
  const longPoint = 'Ran usability sessions with first-time sellers in Tier 2 cities, mapped every drop-off in the catalog upload flow and rewrote the copy for each step. '.repeat(3)
  await dialog.getByLabel('What you did').first().fill(`${longPoint}\n${longPoint}`)
  const panel = await page.evaluate(() => {
    const node = document.querySelector('dialog[open]')
    const scroller = node.querySelector('.overflow-y-auto')
    scroller.scrollTop = scroller.scrollHeight
    const box = node.getBoundingClientRect()
    const footer = node.querySelector('footer').getBoundingClientRect()
    const clipped = [...node.querySelectorAll('textarea')].filter((area) => area.scrollHeight > area.clientHeight + 2).length
    return { top: box.top, bottom: box.bottom, footerBottom: footer.bottom, height: innerHeight, pageScrolls: document.documentElement.style.overflow, clipped }
  })
  await page.mouse.wheel(0, 3000)
  assert.equal(await page.evaluate(() => window.scrollY), 0, 'the page behind the editor does not scroll')
  assert.deepEqual([Math.round(panel.top), Math.round(panel.bottom)], [0, panel.height], 'the editor fills the window exactly')
  assert(Math.abs(panel.footerBottom - panel.height) < 1, 'the footer stays at the bottom after scrolling to the end')
  assert.equal(panel.clipped, 0, 'no text box hides part of its text')
  assert.equal(panel.pageScrolls, 'hidden')
  await shot(page, '4b-editor-scrolled')
  await dialog.getByLabel('What you did').first().fill('Ran 14 usability sessions with first-time sellers.\nRedesigned the catalog upload flow.\nAdded a line in the editor.')
  await dialog.getByLabel('Start').first().fill('31 Feb 2025')
  await dialog.getByText('That day doesn’t exist in that month.').waitFor()
  await shot(page, '4-editor')
  await dialog.getByLabel('Start').first().fill('May 2025')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await dialog.waitFor({ state: 'detached' })
  await page.getByRole('button', { name: 'Continue', exact: true }).click()

  await page.waitForURL('**/app/onboarding/goals')
  await page.getByText('Internships', { exact: true }).click()
  await page.getByRole('button', { name: 'Open workspace' }).click()
  await page.waitForURL(`${app}/app`)

  const saved = await savedProfile(userId)
  assert(saved.completed_at)
  assert(saved.resume_document_id)
  const meesho = saved.resume.experience.find((e) => /Meesho/.test(e.organization ?? e.title))
  assert.equal(meesho.highlights.length, 3)
  assert.equal(meesho.highlights[2], 'Added a line in the editor.')
  assert.deepEqual([meesho.start.year, meesho.start.month, meesho.start.issue], [2025, 5, null])
  assert(saved.resume.skills.flatMap((g) => g.items).includes('Figma'), 'sidebar skills were read from the left column')
  assert(saved.resume.languages.some((l) => l.language === 'Tamil'))
  assert(saved.resume.basics.links.some((l) => l.kind === 'behance'))

  await page.goto(`${app}/app/profile`)
  await page.getByText('Added a line in the editor.').waitFor()
  await shot(page, '5-profile-page')
  await page.reload()
  await page.getByText('Srishti Manipal Institute of Art, Design and Technology', { exact: false }).first().waitFor()
})

// Each file is uploaded from the profile's "Replace resume" screen of one student.
const cases = [
  ['latex-style.pdf', (r) => {
    assert(r.experience.some((e) => /Flipkart/.test(`${e.organization} ${e.title}`)))
    assert.deepEqual(r.basics.links.map((l) => l.kind).filter((k) => k !== 'other').sort(), ['github', 'linkedin'], 'links hidden behind words are found')
    assert(r.projects.some((p) => p.name === 'TinyRaft' && p.url === 'https://github.com/rohanv-dev/tinyraft'))
    assert(r.achievements.length >= 2)
  }],
  ['table-layout.docx', (r) => {
    assert(r.education.some((e) => /Shaheed Sukhdev/.test(e.institution ?? '')), 'education read from a Word table')
    assert(r.experience.some((e) => /Zepto/.test(`${e.organization} ${e.title}`)))
    assert(r.activities.some((a) => /Entrepreneurship Cell/.test(`${a.organization} ${a.role}`)))
    assert(r.basics.links.some((l) => l.kind === 'linkedin'))
  }],
  ['plain.txt', (r) => {
    assert(r.experience.some((e) => /Ather/.test(`${e.organization} ${e.title}`)))
    assert(r.education.some((e) => /Thrissur/.test(`${e.institution}`)))
    assert(r.basics.phone === '+919447012345')
  }],
  ['scanned.pdf', (r) => {
    assert.equal(r.basics.name, 'Imran Shaikh', 'a PDF without a text layer is read from the page image')
    assert(r.experience.some((e) => /Mahindra/.test(`${e.organization} ${e.title}`)))
  }],
  ['phone-photo.jpg', (r) => {
    assert(/Imran/.test(r.basics.name ?? ''), 'a tilted phone photo is read')
    assert(r.skills.flatMap((g) => g.items).some((s) => /solar/i.test(s)))
  }],
  ['adversarial.pdf', (r) => {
    assert(/Arjun/.test(r.basics.name ?? ''))
    const swiggy = r.experience.find((e) => /Swiggy/.test(`${e.organization} ${e.title}`))
    assert.equal(swiggy?.start?.issue, 'invalid_day', '31 June is flagged')
    assert.equal(swiggy?.end?.issue, 'invalid_month', 'month 13 is flagged')
    const chronos = r.experience.find((e) => /Chronos/.test(`${e.organization} ${e.title}`))
    assert(chronos, 'odd entries are kept for the student to judge')
    assert.equal(chronos.start?.issue, 'implausible_year')
    assert(!r.skills.flatMap((g) => g.items).some((s) => /Kubernetes|React/.test(s)), 'nothing invented')
  }],
]

test('PDF, Word, text, scans and phone photos all fill the profile correctly', async (t) => {
  const { page, userId } = await newStudent(t)
  await upload(page, 'plain.txt')
  await page.getByText(/^Found /).waitFor({ timeout: PARSE_TIMEOUT })
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.waitForURL('**/app/onboarding/profile')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.waitForURL('**/app/onboarding/goals')
  await page.getByText('Still exploring', { exact: true }).click()
  await page.getByRole('button', { name: 'Open workspace' }).click()
  await page.waitForURL(`${app}/app`)

  for (const [file, check] of cases) {
    await t.test(file, async () => {
      await page.goto(`${app}/app/profile/edit/resume`)
      const replace = page.getByRole('button', { name: 'Use a different file' })
      if (await replace.isVisible()) await replace.click()
      await upload(page, file)
      await page.getByText(/^(Found |We read your file)/).waitFor({ timeout: PARSE_TIMEOUT })
      await page.getByRole('button', { name: 'Save', exact: true }).click()
      await page.waitForURL(`${app}/app/profile`)
      const saved = await savedProfile(userId)
      try { check(saved.resume) } catch (failure) {
        const { data: doc } = await admin.from('resume_documents').select('method, model, report, timings').eq('id', saved.resume_document_id).single()
        const { data: calls } = await admin.from('llm_calls').select('purpose, model, outcome, http_status, prompt_tokens, completion_tokens, error').eq('document_id', saved.resume_document_id).order('id')
        console.log('DIAGNOSTICS:', JSON.stringify({ method: doc.method, model: doc.model, stats: doc.report.stats, timings: doc.timings, calls, experience: saved.resume.experience.length, other: saved.resume.other.length }))
        throw failure
      }
      const { data: doc } = await admin.from('resume_documents').select('mime_type, status, method, storage_path').eq('id', saved.resume_document_id).single()
      assert.equal(doc.status, 'parsed')
      assert(doc.storage_path.startsWith(`${userId}/`))
      if (/scanned|photo/.test(file)) assert.equal(doc.method, 'vision')
    })
  }
})

test('files that are not resumes, or cannot be read, get a clear message', async (t) => {
  const { page } = await newStudent(t, { width: 390, height: 844 })
  const expectations = [
    ['recipe.pdf', 'This doesn’t look like a resume'],
    ['encrypted.pdf', 'This PDF is password protected'],
    ['long.pdf', 'This PDF has 60 pages'],
    ['not-really.pdf', 'We can read PDF, Word'],
    ['old-word.doc', 'older Word file'],
    ['empty.txt', 'This file is empty'],
    ['blank.pdf', 'couldn’t find any text'],
  ]
  for (const [file, message] of expectations) {
    const replace = page.getByRole('button', { name: 'Use a different file' })
    if (await replace.isVisible()) await replace.click()
    await upload(page, file)
    await page.getByText(message, { exact: false }).waitFor({ timeout: PARSE_TIMEOUT })
  }
  // The recipe parsed, so the student may still continue with it. Nothing is blocked.
})

test('pasting text works, and students without a resume can still finish', async (t) => {
  const { page, userId } = await newStudent(t)
  await page.getByRole('button', { name: 'Paste text instead' }).click()
  await page.getByLabel('Paste your resume').fill(readFileSync(fixtures + 'plain.txt', 'utf8').replace('PRIYA NAIR', 'Priya Nair (pasted)'))
  await page.getByRole('button', { name: 'Read this text' }).click()
  await page.getByText(/^Found /).waitFor({ timeout: PARSE_TIMEOUT })
  await page.getByRole('button', { name: 'Use a different file' }).click()
  await page.getByRole('button', { name: 'I don’t have a resume yet' }).click()
  await page.waitForURL('**/app/onboarding/profile')
  await page.getByLabel('Something you’ve worked on').fill('Built a rainwater tank level sensor for my apartment block.')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.waitForURL('**/app/onboarding/goals')
  await page.getByText('Part-time work', { exact: true }).click()
  await page.getByRole('button', { name: 'Open workspace' }).click()
  await page.waitForURL(`${app}/app`)
  const saved = await savedProfile(userId)
  assert.equal(saved.resume_document_id, null)
  assert.match(saved.background, /rainwater/)
})

test('settings export real data, return the original file, and delete the account everywhere', async (t) => {
  const { page, userId } = await newStudent(t)
  await upload(page, 'plain.txt')
  await page.getByText(/^Found /).waitFor({ timeout: PARSE_TIMEOUT })
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.waitForURL('**/app/onboarding/profile')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.waitForURL('**/app/onboarding/goals')
  await page.getByText('Internships', { exact: true }).click()
  await page.getByRole('button', { name: 'Open workspace' }).click()
  await page.waitForURL(`${app}/app`)

  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('link', { name: 'Settings' }).click()
  await page.waitForURL('**/app/settings')
  await shot(page, '6-settings')
  const exported = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download my data' }).click()
  const data = JSON.parse(readFileSync(await (await exported).path(), 'utf8'))
  assert.equal(data.account.id, userId)
  assert.deepEqual(data.profile.opportunities, ['internship'])
  assert.equal(data.resume_documents.length, 1)
  assert(data.resume_documents[0].resume.experience.some((e) => /Ather/.test(`${e.organization} ${e.title}`)))

  const original = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download my resume file' }).click()
  const bytes = readFileSync(await (await original).path(), 'utf8')
  assert.equal(bytes, readFileSync(fixtures + 'plain.txt', 'utf8'), 'the stored file is the exact upload')

  const remove = page.getByRole('button', { name: 'Delete account' })
  assert(await remove.isDisabled(), 'deleting needs the confirmation phrase')
  await page.getByLabel(/to confirm/).fill('delete my account')
  await remove.click()
  await page.waitForURL(`${app}/`)
  const { data: gone } = await admin.auth.admin.getUserById(userId)
  assert(!gone?.user, 'user removed')
  const [{ data: profiles }, { data: documents }, { data: files }] = await Promise.all([
    admin.from('candidate_profiles').select('user_id').eq('user_id', userId),
    admin.from('resume_documents').select('id').eq('user_id', userId),
    admin.storage.from('resumes').list(userId),
  ])
  assert.deepEqual([profiles.length, documents.length, files.length], [0, 0, 0])
})
