import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { after, before, test } from 'node:test'
import { chromium } from 'playwright-core'
import { emptyResume } from '../../supabase/functions/_shared/resume/schema.ts'

const api = 'https://standout-browser-test.supabase.co'
const id = '10000000-0000-4000-8000-000000000001'
const email = 'student@example.net'
const password = 'long seaside passphrase'
const tokenHash = 'a'.repeat(64)
const captcha = 'test-turnstile-response'
const screenshotDirectory = process.env.STANDOUT_TEST_SCREENSHOTS
let browser
let userMetadata = { full_name: 'Avery' }
let app
let frontend

before(async () => {
  const server = createServer()
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address()
  await new Promise((resolve) => server.close(resolve))
  app = `http://127.0.0.1:${port}`
  frontend = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--mode', 'test'], {
    env: {
      ...process.env,
      VITE_SUPABASE_URL: api,
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_browser_fixture',
      VITE_TURNSTILE_SITE_KEY: 'test-turnstile-site-key',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let log = ''
  frontend.stdout.on('data', (chunk) => { log += chunk })
  frontend.stderr.on('data', (chunk) => { log += chunk })
  for (let i = 0; i < 80; i++) {
    if (await fetch(app).then((response) => response.ok, () => false)) break
    assert(frontend.exitCode === null, log)
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  assert.equal((await fetch(app)).status, 200, log)
  browser = await chromium.launch(process.env.PLAYWRIGHT_CHROME_CHANNEL
    ? { channel: process.env.PLAYWRIGHT_CHROME_CHANNEL }
    : { channel: 'chrome' })
  if (screenshotDirectory) await mkdir(screenshotDirectory, { recursive: true })
})

after(async () => {
  await browser?.close()
  frontend?.kill()
})

function makeSession() {
  const confirmed = new Date().toISOString()
  const claims = Buffer.from(JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
  return {
    access_token: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${claims}.test-signature`,
    refresh_token: 'browser-test-refresh-token',
    expires_in: 3600,
    token_type: 'bearer',
    user: {
      id, email, email_confirmed_at: confirmed, confirmed_at: confirmed,
      user_metadata: userMetadata,
      created_at: confirmed, app_metadata: { provider: 'email' }, aud: 'authenticated',
    },
  }
}

const fixtureStartups = [
  { id: 's1', slug: 'greenloop', name: 'GreenLoop', website: 'https://greenloop.example/', logo_url: null, one_liner: 'Recycling pickup for apartments', description: 'We collect and sort recycling.',
    industry: 'Climate tech', industries: [], tags: [], city: 'Pune', locations: 'Pune, India', team_size: 12, year_founded: 2023, batch: 'Summer 2024', backers: ['Y Combinator'], stage: null, open_jobs: 1,
    source_url: 'https://www.ycombinator.com/companies/greenloop', linkedin_url: null, twitter_url: null, github_url: null, updated_at: '2026-12-06T10:00:00Z', details_synced_at: '2026-12-06T10:00:00Z',
    startup_jobs: [{ id: 'j1', title: 'Product Designer', role: 'Design', employment_type: 'Internship', location: 'Pune', remote: false, salary: null, equity: null, min_experience: null, skills: ['Figma'], url: 'https://jobs.example/1', posted_at: '2026-12-01T00:00:00Z', source: 'yc' }],
    startup_founders: [{ id: 'f1', full_name: 'Maya Rao', title: 'Founder', bio: 'Built GreenLoop.', avatar_url: null, linkedin_url: null, twitter_url: null }] },
  { id: 's2', slug: 'quietco', name: 'QuietCo', website: null, logo_url: null, one_liner: 'Back-office software', description: null, industry: 'B2B', industries: [], tags: [], city: null, locations: null,
    team_size: null, year_founded: null, batch: null, backers: ['Peak XV'], stage: null, open_jobs: 0, source_url: null, linkedin_url: null, twitter_url: null, github_url: null, updated_at: '2026-12-06T10:00:00Z', details_synced_at: null,
    startup_jobs: [], startup_founders: [] },
]

function completedProfile() {
  return {
    user_id: id, next_step: 3, completed_at: '2026-12-06T06:00:00Z', revision: 3,
    display_name: 'Avery', opportunities: ['internship'], interests: ['design'],
    direction: 'Climate tech', education_stage: 'independent', background: 'Organized a makerspace.',
    resume: null, resume_document_id: null,
  }
}

async function setup(t, options = {}) {
  const context = await browser.newContext({
    viewport: options.mobile ? { width: 390, height: 844 } : { width: 1440, height: 960 },
    isMobile: Boolean(options.mobile), hasTouch: Boolean(options.mobile),
    reducedMotion: 'reduce',
  })
  t.after(() => context.close())
  const state = {
    profile: options.profile ?? null,
    password,
    logouts: [],
    emailRequests: [],
    verifications: [],
    exchanges: [],
    failRead: false,
    failSave: false,
    conflict: false,
    recoveryUsed: false,
    contact: {},
    optOuts: [],
  }
  await context.route('https://challenges.cloudflare.com/turnstile/**', (route) => route.fulfill({
    contentType: 'application/javascript', body: `window.turnstile = { render(_el, options) {
      setTimeout(() => options.callback('${captcha}'), 0)
      return 'test-widget'
    }, remove() {} }`,
  }))
  await context.route(`${api}/**`, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const method = request.method()
    const payload = request.postDataJSON() ?? {}
    const send = (json, status = 200) => route.fulfill({ json, status, headers: status === 503 ? { 'Retry-After': '0' } : undefined })
    const noContent = () => route.fulfill({ status: 204, body: '' })
    const fail = (code, status = 400) => send({ code, error_code: code, message: code, msg: code }, status)

    if (url.pathname === '/auth/v1/token') {
      const grant = url.searchParams.get('grant_type')
      if (grant === 'password') {
        assert.equal(payload.gotrue_meta_security.captcha_token, captcha)
        if (payload.password !== state.password) return fail('invalid_credentials')
      } else if (grant === 'pkce') {
        state.exchanges.push(payload)
        if (!['test-google-code', 'test-confirmation-code', 'test-recovery-code'].includes(payload.auth_code)) return fail('bad_code_verifier')
      }
      return send(makeSession())
    }
    if (url.pathname === '/auth/v1/authorize') {
      assert.equal(url.searchParams.get('provider'), 'google')
      assert.equal(url.searchParams.get('redirect_to'), app + '/auth/callback')
      assert(url.searchParams.get('code_challenge'))
      return route.fulfill({ status: 302, headers: { location: app + '/auth/callback?code=test-google-code' } })
    }
    if (['/auth/v1/signup', '/auth/v1/recover', '/auth/v1/resend'].includes(url.pathname)) {
      assert.equal(payload.gotrue_meta_security.captcha_token, captcha)
      state.emailRequests.push({ url: url.pathname, redirect: url.searchParams.get('redirect_to') })
      return send(url.pathname.endsWith('/signup') ? { ...makeSession().user, email_confirmed_at: undefined } : {})
    }
    if (url.pathname === '/auth/v1/verify') {
      state.verifications.push(payload)
      if (payload.token_hash !== tokenHash || (payload.type === 'recovery' && state.recoveryUsed)) return fail('otp_expired', 403)
      if (payload.type === 'recovery') state.recoveryUsed = true
      return send(makeSession())
    }
    if (url.pathname === '/auth/v1/logout') {
      state.logouts.push(url.searchParams.get('scope'))
      return noContent()
    }
    if (url.pathname === '/auth/v1/user' && method === 'PUT') {
      state.password = payload.password
      return send(makeSession().user)
    }
    if (url.pathname === '/rest/v1/candidate_profiles') {
      if (state.failRead) return fail('temporarily_unavailable', 500)
      assert.equal(url.searchParams.get('user_id'), `eq.${id}`)
      assert(request.headers().authorization?.endsWith('.test-signature'))
      return send(state.profile ? [state.profile] : [])
    }
    if (url.pathname === '/rest/v1/rpc/save_candidate_profile_step') {
      if (state.failSave) return fail('temporarily_unavailable', 503)
      if (state.conflict || (state.profile?.revision ?? 0) !== payload.p_expected_revision) return fail('40001', 409)
      const previous = state.profile ?? {
        user_id: id, next_step: 1, revision: 0, display_name: '', opportunities: [],
        interests: [], direction: '', education_stage: null, background: '', completed_at: null, resume: null, resume_document_id: null,
      }
      state.profile = {
        ...previous, ...payload.p_values, revision: previous.revision + 1,
        next_step: Math.max(previous.next_step, Math.min(payload.p_step + 1, 3)),
        completed_at: payload.p_step === 3 ? new Date().toISOString() : previous.completed_at,
      }
      return send(state.profile)
    }
    if (url.pathname === '/rest/v1/startups') return send(state.startupsFail ? null : state.startups ?? fixtureStartups)
    if (url.pathname === '/rest/v1/startup_founders') return send([{ source: 'yc' }, { source: 'peakxv' }])
    if (url.pathname === '/rest/v1/outreach' || url.pathname === '/rest/v1/founder_emails') return send([])
    if (url.pathname === '/rest/v1/rpc/contact_state') return send(payload.p_founder_ids.map((founder_id) => ({ founder_id, suppressed: false, students: 0, max_students: 3, window_days: 30, mine: false, opens_at: null, others: 0, ...state.contact[founder_id] })))
    if (url.pathname === '/rest/v1/rpc/contact_summary') return state.summaryFail ? fail('temporarily_unavailable', 500) : send({ emails: 4, domains: 1, founders_suppressed: 3, founders_at_limit: 2, founders_contacted: 5, max_students: 3, window_days: 30 })
    if (url.pathname === '/rest/v1/public_profiles') return send([])
    if (url.pathname === '/rest/v1/contact_limits') return send({ max_students: 3, window_days: 30 })
    if (url.pathname === '/functions/v1/opt-out') {
      state.optOuts.push(payload)
      return state.optOutFail ? send({ error: { code: 'rate_limited', message: 'Too many requests from this connection. Try again in a few minutes.' } }, 429) : send({ ok: true, whole_domain: payload.whole_domain, shared_domain: false })
    }
    assert.fail(`Unhandled browser fixture request: ${method} ${url.pathname}`)
  })
  const page = await context.newPage()
  page.setDefaultTimeout(15000)
  return { page, state }
}

async function login(page, secret = password) {
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(secret)
  await page.getByRole('button', { name: 'Sign in with email' }).click()
}

async function capture(page, name) {
  if (screenshotDirectory) await page.screenshot({ path: join(screenshotDirectory, name + '.png'), fullPage: true })
}

test('email signup confirms across browser sessions and gates new users', async (t) => {
  const { page, state } = await setup(t)
  await page.goto(app + '/signup')
  await page.getByLabel('Your name').fill('Avery')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Create account with email' }).click()
  await page.getByRole('heading', { name: 'Check your inbox' }).waitFor()
  assert.deepEqual(state.emailRequests, [{ url: '/auth/v1/signup', redirect: app + '/auth/confirm' }])
  await page.getByRole('link', { name: 'Resend email' }).click()
  assert.equal(await page.getByLabel('Email', { exact: true }).inputValue(), email)
  await page.getByRole('button', { name: 'Send confirmation link' }).click()
  await page.getByRole('heading', { name: 'Check your inbox' }).waitFor()
  assert.equal(state.emailRequests.at(-1).redirect, app + '/auth/confirm')

  const { page: second, state: secondState } = await setup(t)
  await second.goto(app + '/auth/confirm?token_hash=' + tokenHash)
  await second.getByRole('heading', { name: 'Confirm your email' }).waitFor()
  assert.equal(secondState.verifications.length, 0, 'a GET must not consume the email link')
  assert.equal(new URL(second.url()).search, '')
  await second.getByRole('button', { name: 'Confirm email' }).click()
  await second.waitForURL('**/app/onboarding/resume')
  assert.equal(secondState.verifications[0].type, 'email')
})

test('mobile onboarding saves each step, resumes after reload, and preserves a protected destination', async (t) => {
  const { page, state } = await setup(t, { mobile: true })
  await page.goto(app + '/app/profile')
  await page.waitForURL('**/login?next=*')
  await login(page)
  await page.waitForURL('**/app/onboarding/resume?next=*')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByRole('alert').getByText('Upload or paste your resume', { exact: false }).waitFor()
  await page.getByRole('button', { name: 'I don’t have a resume yet' }).click()
  await page.waitForURL('**/app/onboarding/profile?next=*')
  await page.goto(app + '/app/onboarding?next=%2Fapp%2Fprofile')
  await page.waitForURL('**/app/onboarding/profile?next=*')
  assert.equal(await page.getByLabel('What should we call you?').inputValue(), 'Avery')
  await page.getByLabel('Where are you now?').selectOption('vocational')
  await page.getByLabel('Something you’ve worked on').fill('Built a tool for the campus makerspace.')
  await capture(page, 'onboarding-profile-mobile')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.waitForURL('**/app/onboarding/goals?next=*')
  assert.equal(state.profile.background, 'Built a tool for the campus makerspace.')
  await page.getByRole('button', { name: 'Open workspace' }).click()
  await page.getByRole('alert').getByText('Choose an option', { exact: false }).waitFor()
  await page.getByText('Still exploring', { exact: true }).click()
  await page.getByText('Internships', { exact: true }).click()
  assert.equal(await page.getByRole('checkbox', { name: 'Still exploring' }).isChecked(), false)
  await page.getByRole('checkbox', { name: 'Design', exact: true }).press('Space')
  await capture(page, 'onboarding-goals-mobile')
  assert.equal(state.profile.completed_at, null)
  await page.getByRole('button', { name: 'Open workspace' }).click()
  await page.waitForURL('**/app/profile')
  assert(state.profile.completed_at)
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.waitForURL('**/login')
  await login(page)
  await page.waitForURL('**/app')
  await page.getByRole('heading', { name: 'Where you could start' }).waitFor()
})

test('Google uses PKCE, blocks external next URLs, and sends returning users to their workspace', async (t) => {
  const { page, state } = await setup(t, { profile: completedProfile() })
  await page.goto(app + '/login?next=' + encodeURIComponent('//example.org'))
  await page.getByRole('button', { name: 'Continue with Google' }).click()
  await page.waitForURL('**/app')
  assert.equal(state.exchanges.length, 1)
  assert(state.exchanges[0].code_verifier.length >= 43)
  await page.goto(app + '/app/onboarding/goals')
  await page.waitForURL('**/app')
  await page.goto(app + '/app/profile/edit/goals')
  await page.getByLabel('Anything more specific? (optional)').fill('Education technology')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.waitForURL('**/app/profile')
  assert.equal(state.profile.direction, 'Education technology')
  assert(state.profile.completed_at)
  await page.goto(app + '/app/profile/edit')
  await page.waitForURL('**/app/profile/edit/resume')
})

test('password reset uses an isolated session, updates the password, and revokes refresh sessions', async (t) => {
  const { page, state } = await setup(t, { profile: completedProfile() })
  await page.goto(app + '/forgot-password')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await page.getByRole('heading', { name: 'Check your inbox' }).waitFor()
  assert.equal(state.emailRequests[0].redirect, app + '/auth/recovery')
  await page.goto(app + '/auth/recovery?token_hash=' + tokenHash)
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByRole('heading', { name: 'Choose a new password' }).waitFor()
  assert.equal(state.verifications[0].type, 'recovery')

  const other = await page.context().newPage()
  await other.goto(app + '/app')
  await other.waitForURL('**/login?next=*')
  const newPassword = 'new rainy afternoon secret'
  await page.getByLabel('New password', { exact: true }).fill(newPassword)
  await page.getByLabel('Confirm password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Update password' }).click()
  await page.getByRole('alert').getByText('The passwords need to match.').waitFor()
  await page.getByLabel('Confirm password', { exact: true }).fill(newPassword)
  await page.getByRole('button', { name: 'Update password' }).click()
  await page.getByRole('heading', { name: 'Password updated' }).waitFor()
  assert.deepEqual(state.logouts, ['global'])
  await page.getByRole('link', { name: 'Continue to sign in' }).click()
  await login(page, newPassword)
  await page.waitForURL('**/app')
})

test('a premature link, network failures, and a concurrent edit have recoverable UI', async (t) => {
  const { page, state } = await setup(t)
  await page.goto(app + '/login?next=%2Fapp%2Fonboarding%2Fgoals')
  state.failRead = true
  await login(page)
  await page.getByRole('heading', { name: 'We couldn’t load your profile' }).waitFor()
  state.failRead = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await page.waitForURL('**/app/onboarding/resume')
  await capture(page, 'onboarding-resume-desktop')
  state.failSave = true
  await page.getByRole('button', { name: 'I don’t have a resume yet' }).click()
  await page.getByRole('alert').getByText('Your answers are still here.', { exact: false }).waitFor()
  assert.equal(new URL(page.url()).pathname, '/app/onboarding/resume')
  state.failSave = false
  state.conflict = true
  await page.getByRole('button', { name: 'I don’t have a resume yet' }).click()
  await page.getByRole('alert').getByText('another tab or device', { exact: false }).waitFor()
  state.conflict = false
  await page.getByRole('button', { name: 'Reload profile' }).click()
  await page.getByRole('heading', { name: 'Start with your resume.' }).waitFor()
})

test('the landing Google action starts sign-in directly', async (t) => {
  const { page, state } = await setup(t)
  await page.goto(app)
  await page.getByRole('button', { name: 'Sign up with Google' }).click()
  await page.waitForURL('**/app/onboarding/resume')
  assert.equal(state.exchanges.length, 1)
})

test('rejected credentials and expired links leave the workspace protected', async (t) => {
  const { page } = await setup(t)
  await page.goto(app + '/login')
  await login(page, 'incorrect long passphrase')
  await page.getByRole('alert').getByText('We couldn’t sign you in.', { exact: false }).waitFor()
  await page.goto(app + '/auth/recovery?token_hash=' + 'b'.repeat(64))
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.getByRole('heading', { name: 'This link is no longer valid' }).waitFor()
  await page.goto(app + '/app/profile')
  await page.waitForURL('**/login?next=*')
})

test('the default confirmation link works in another tab of the signup browser', async (t) => {
  const { page, state } = await setup(t)
  await page.goto(app + '/signup')
  await page.getByLabel('Your name').fill('Avery')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Create account with email' }).click()
  await page.getByRole('heading', { name: 'Check your inbox' }).waitFor()
  const callback = await page.context().newPage()
  await callback.goto(app + '/auth/confirm?code=test-confirmation-code')
  await callback.getByRole('button', { name: 'Confirm email' }).click()
  await callback.waitForURL('**/app/onboarding/resume')
  assert.equal(state.exchanges[0].auth_code, 'test-confirmation-code')
  assert(state.exchanges[0].code_verifier.length >= 43)
})

test('the default reset link verifies after opening a new tab and never signs into the workspace', async (t) => {
  const { page, state } = await setup(t)
  await page.goto(app + '/forgot-password')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await page.getByRole('heading', { name: 'Check your inbox' }).waitFor()
  const callback = await page.context().newPage()
  await callback.goto(app + '/auth/recovery?code=test-recovery-code')
  await callback.getByRole('button', { name: 'Continue', exact: true }).click()
  await callback.getByRole('heading', { name: 'Choose a new password' }).waitFor()
  assert.equal(state.exchanges[0].auth_code, 'test-recovery-code')
  assert(state.exchanges[0].code_verifier.length >= 43)
  await page.goto(app + '/app')
  await page.waitForURL('**/login?next=*')
})

async function onboardingLayout(page) {
  return page.evaluate(() => ({
    overflow: document.documentElement.scrollHeight - innerHeight,
    innerScrollers: [...document.querySelectorAll('body *')].filter((element) => {
      const { overflowY } = getComputedStyle(element)
      return /(auto|scroll)/.test(overflowY) && element.scrollHeight > element.clientHeight + 1 && element.tagName !== 'TEXTAREA'
    }).length,
  }))
}

async function inView(locator, height) {
  const box = await locator.boundingBox()
  return box.y >= 0 && box.y + box.height <= height
}

async function toGoals(page) {
  await page.getByRole('button', { name: 'I don’t have a resume yet' }).click()
  await page.waitForURL('**/app/onboarding/profile')
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.waitForURL('**/app/onboarding/goals')
}

test('every onboarding step fits common laptop windows without scrolling', async (t) => {
  for (const [width, height] of [[1440, 905], [1280, 720], [1366, 768], [1920, 1080]]) {
    const { page } = await setup(t)
    await page.setViewportSize({ width, height })
    await page.goto(app + '/login')
    await login(page)
    for (const [step, action] of [['resume', 'Continue'], ['profile', 'Continue'], ['goals', 'Open workspace']]) {
      await page.waitForURL(`**/app/onboarding/${step}`)
      await page.locator('h1').waitFor()
      const layout = await onboardingLayout(page)
      assert.equal(layout.overflow, 0, `${step} scrolls by ${layout.overflow}px at ${width}x${height}`)
      assert.equal(layout.innerScrollers, 0, `${step} has an inner scrollbar at ${width}x${height}`)
      assert(await inView(page.getByRole('button', { name: action, exact: true }), height), `${action} is cut off at ${width}x${height}`)
      if (step === 'resume') await page.getByRole('button', { name: 'I don’t have a resume yet' }).click()
      else if (step === 'profile') await page.getByRole('button', { name: 'Continue', exact: true }).click()
    }
  }
})

test('short desktop windows scroll the page with the action bar pinned', async (t) => {
  const { page } = await setup(t)
  await page.goto(app + '/login')
  await login(page)
  await page.waitForURL('**/app/onboarding/resume')
  await toGoals(page)
  await page.setViewportSize({ width: 1280, height: 540 })
  await page.getByText('Internships', { exact: true }).click()
  const action = page.getByRole('button', { name: 'Open workspace', exact: true })
  const layout = await onboardingLayout(page)
  assert(layout.overflow > 0, 'the page should be taller than a 540px window')
  assert.equal(layout.innerScrollers, 0)
  assert(await inView(action, 540), 'the action stays visible before scrolling')
  const preview = page.locator('aside')
  const previewTop = await preview.evaluate((panel) => panel.getBoundingClientRect().top)
  await page.mouse.move(300, 300)
  await page.mouse.wheel(0, 1200)
  await page.waitForFunction(() => window.scrollY > 0)
  assert(await inView(action, 540), 'the action stays visible after scrolling')
  const previewShift = Math.abs(await preview.evaluate((panel) => panel.getBoundingClientRect().top) - previewTop)
  assert(previewShift < 1, `the photo panel should stay pinned, moved ${previewShift}px`)
})

test('mobile onboarding scrolls as a normal page with Continue in reach', async (t) => {
  const { page } = await setup(t, { mobile: true })
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto(app + '/login')
  await login(page)
  await page.waitForURL('**/app/onboarding/resume')
  await toGoals(page)
  const layout = await onboardingLayout(page)
  assert(layout.overflow > 0)
  assert.equal(layout.innerScrollers, 0)
  assert.equal(await page.locator('aside').isVisible(), false)
  const action = page.getByRole('button', { name: 'Open workspace', exact: true })
  assert(await inView(action, 640))
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  assert(await page.evaluate(() => window.scrollY > 0))
  assert(await inView(action, 640))
  assert(await page.getByLabel('Anything more specific? (optional)').isVisible())
})

test('onboarding shows the Google account photo and ignores photos from other hosts', async (t) => {
  t.after(() => { userMetadata = { full_name: 'Avery' } })
  const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
  for (const { avatar, google, src } of [
    { avatar: 'https://lh3.googleusercontent.com/a/ACg8ocTestPhoto=s96-c', google: 200, src: 'https://lh3.googleusercontent.com/a/ACg8ocTestPhoto=s192-c' },
    { avatar: 'https://lh3.googleusercontent.com/a/ACg8ocGone=s96-c', google: 404, src: null },
    { avatar: 'https://tracker.example/pixel.png', google: 200, src: null },
  ]) {
    userMetadata = { full_name: 'Avery', avatar_url: avatar }
    const { page } = await setup(t)
    const photoRequests = []
    await page.route('https://lh3.googleusercontent.com/**', (route) => {
      photoRequests.push(route.request().headers().referer ?? null)
      return google === 200 ? route.fulfill({ contentType: 'image/png', body: pixel }) : route.fulfill({ status: 404, body: '' })
    })
    await page.route('https://tracker.example/**', () => assert.fail('a photo from an untrusted host was requested'))
    await page.goto(app + '/login')
    await login(page)
    await page.waitForURL('**/app/onboarding/resume')
    const card = page.locator('aside')
    const photo = card.locator('img[referrerpolicy="no-referrer"]')
    if (src) {
      await photo.waitFor()
      assert.equal(await photo.getAttribute('src'), src)
      assert(await photo.evaluate((image) => image.complete && image.naturalWidth > 0))
      assert.deepEqual(photoRequests, [null], 'the photo request carries no referrer')
    } else {
      await card.getByText('A', { exact: true }).waitFor()
      assert.equal(await photo.count(), 0)
    }
  }
})

test('the workspace sidebar marks only the current page', async (t) => {
  const { page } = await setup(t, { profile: completedProfile() })
  await page.goto(app + '/login')
  await login(page)
  await page.waitForURL('**/app')
  for (const [path, label] of [['/app', 'Discover'], ['/app/people', 'People'], ['/app/pipeline', 'Pipeline'], ['/app/data', 'Data & method'], ['/app/profile', 'Profile'], ['/app/settings', 'Settings']]) {
    await page.goto(app + path)
    const nav = page.getByRole('navigation', { name: 'Workspace' })
    await nav.getByRole('link', { name: label }).waitFor()
    const current = await nav.locator('[aria-current="page"]').allTextContents()
    assert.deepEqual(current.map((text) => text.trim()), [label], `on ${path}`)
  }
  await page.goto(app + '/app')
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('link', { name: 'Settings' }).click()
  await page.waitForURL('**/app/settings')
  await page.getByRole('heading', { name: 'Settings' }).waitFor()
  await page.mouse.move(700, 700)
  // Link colours fade over a short transition, so read them until they settle.
  const read = () => page.getByRole('navigation', { name: 'Workspace' }).getByRole('link').evaluateAll((links) =>
    links.map((link) => [link.textContent.trim(), getComputedStyle(link).backgroundColor !== 'rgba(0, 0, 0, 0)']))
  const expected = [['Discover', false], ['People', false], ['Pipeline', false], ['Data & method', false], ['Profile', false], ['Settings', true]]
  let backgrounds = await read()
  for (let i = 0; i < 20 && JSON.stringify(backgrounds) !== JSON.stringify(expected); i++) { await page.waitForTimeout(100); backgrounds = await read() }
  assert.deepEqual(backgrounds, expected)
})

test('Discover ranks startups from the database, filters them, and opens a company', async (t) => {
  const { page } = await setup(t, { profile: completedProfile() })
  await page.goto(app + '/login')
  await login(page)
  await page.waitForURL('**/app')
  const cards = page.locator('main a[href^="/app/startups/"]')
  await cards.first().waitFor()
  assert.deepEqual(await cards.locator('h2').allTextContents(), ['GreenLoop', 'QuietCo'], 'the company hiring in the student’s area comes first')
  await page.getByText('They are hiring for', { exact: true }).first().waitFor()
  await page.getByText('Product Designer', { exact: true }).first().waitFor()
  await page.getByText('Why now', { exact: true }).first().waitFor()
  await page.getByText('How this is ranked').click()
  await page.getByText('What you share, 50%.').waitFor()
  await page.getByText('Has an internship open').waitFor()
  await page.getByRole('searchbox', { name: 'Search startups' }).fill('(.*[')
  await page.getByText('No startups match.').waitFor()
  await page.getByRole('searchbox', { name: 'Search startups' }).fill('quiet')
  assert.deepEqual(await cards.locator('h2').allTextContents(), ['QuietCo'])
  await page.getByRole('searchbox', { name: 'Search startups' }).fill('')
  await page.getByRole('button', { name: 'Hiring now' }).click()
  assert.deepEqual(await cards.locator('h2').allTextContents(), ['GreenLoop'])
  await cards.first().click()
  await page.waitForURL('**/app/startups/greenloop')
  await page.getByRole('heading', { name: 'GreenLoop' }).waitFor()
  await page.getByText('Maya Rao').waitFor()
  await page.getByText('Product Designer').first().waitFor()
  await page.getByRole('button', { name: 'Write email' }).waitFor()
  await page.goto(app + '/app/startups/not-a-company')
  await page.getByRole('heading', { name: /This page doesn.t exist/ }).waitFor()
})

test('People groups the reasons and marks a tie few founders share', async (t) => {
  const resume = { ...emptyResume(), experience: [{ id: 'e1', organization: 'Zerodha', title: 'Intern', location: null, start: null, end: null, current: false, highlights: [] }] }
  const { page, state } = await setup(t, { profile: { ...completedProfile(), resume } })
  const [greenloop] = fixtureStartups
  state.startups = [
    { ...greenloop, startup_founders: [{ ...greenloop.startup_founders[0], bio: 'Spent three years at Zerodha before starting GreenLoop.' }] },
    ...Array.from({ length: 40 }, (_, i) => ({ ...greenloop, id: `x${i}`, slug: `x${i}`, name: `Filler ${i}`, startup_jobs: [], startup_founders: [{ ...greenloop.startup_founders[0], id: `xf${i}`, full_name: `Person ${i}`, bio: `Worked on thing ${i}.` }] })),
  ]
  await page.goto(app + '/login')
  await login(page)
  await page.waitForURL('**/app')
  await page.goto(app + '/app/people')
  const card = page.locator('article').first()
  await card.getByRole('heading', { name: 'Maya Rao' }).waitFor()
  await card.getByText('You share', { exact: true }).waitFor()
  await card.getByText('You both have Zerodha in your background').waitFor()
  await card.getByText('Only 1 founder here shares this').waitFor()
  await card.getByText('They are hiring for', { exact: true }).waitFor()
  await card.getByText('Why now', { exact: true }).waitFor()
  await page.getByText('How this is ranked').click()
  await page.getByText('Why now, 20%.').waitFor()
})

test('Discover shows a retry when the list can’t load', async (t) => {
  const { page, state } = await setup(t, { profile: completedProfile() })
  state.startupsFail = true
  await page.goto(app + '/login')
  await login(page)
  await page.getByRole('alert').getByText('We couldn’t load the startups.').waitFor()
  state.startupsFail = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await page.getByRole('heading', { name: 'GreenLoop' }).waitFor()
})

test('a founder who opted out, or who has heard from three students, shows the reason instead of the write button', async (t) => {
  const { page, state } = await setup(t, { profile: completedProfile() })
  state.contact.f1 = { students: 2 }
  await page.goto(app + '/login')
  await login(page)
  await page.waitForURL('**/app')
  await page.goto(app + '/app/startups/greenloop')
  await page.getByText('2 of 3 spots used in the last 30 days').waitFor()
  await page.getByRole('button', { name: 'Write email' }).waitFor()

  state.contact.f1 = { students: 3, others: 1, opens_at: '2027-01-03T10:00:00Z' }
  await page.goto(app + '/app/startups/greenloop')
  await page.getByText('Three students have already written to this founder in the last 30 days. Try again after 3 Jan 2027, or write to another founder at GreenLoop.').waitFor()
  assert.equal(await page.getByRole('button', { name: 'Write email' }).count(), 0)

  state.contact.f1 = { suppressed: true }
  await page.goto(app + '/app/people')
  await page.getByText('This founder asked not to be contacted.').waitFor()
  assert.equal(await page.getByRole('button', { name: 'Write email' }).count(), 0)
  await capture(page, 'people-opted-out')
})

test('anyone can opt out from a public page, with the company domain as an option', async (t) => {
  const { page, state } = await setup(t)
  await page.goto(app + '/opt-out')
  await page.getByRole('heading', { name: /Opt out of emails/ }).waitFor()
  await page.getByText(/No more than 3 different students can write to the same founder in any 30 days/).waitFor()
  await page.getByRole('button', { name: 'Opt out' }).click()
  await page.getByRole('alert').getByText('Enter one email address, like name@company.com.').waitFor()
  assert.deepEqual(state.optOuts, [])

  await page.getByLabel('Your email address').fill('Maya.Rao+hello@GreenLoop.example')
  await page.getByText('greenloop.example').first().waitFor()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Opt out' }).click()
  await page.getByText('You’re opted out.').waitFor()
  await page.getByText('anyone at').waitFor()
  assert.deepEqual(state.optOuts, [{ email: 'maya.rao@greenloop.example', whole_domain: true }])
  await capture(page, 'opt-out-done')

  await page.getByRole('button', { name: 'Opt out another address' }).click()
  await page.getByLabel('Your email address').fill('someone@gmail.com')
  await page.getByText('gmail.com is a shared email provider, so only your address is blocked.').waitFor()
  assert.equal(await page.getByRole('checkbox').isDisabled(), true)
  await page.getByRole('button', { name: 'Opt out' }).click()
  await page.getByText('You’re opted out.').waitFor()
  assert.deepEqual(state.optOuts.at(-1), { email: 'someone@gmail.com', whole_domain: false })
})

test('the opt-out page shows the server’s answer when the caller is limited', async (t) => {
  const { page, state } = await setup(t)
  state.optOutFail = true
  await page.goto(app + '/opt-out')
  await page.getByLabel('Your email address').fill('a@b.co')
  await page.getByRole('button', { name: 'Opt out' }).click()
  await page.getByRole('alert').getByText('Too many requests from this connection. Try again in a few minutes.').waitFor()
  assert.equal(await page.getByText('You’re opted out.').count(), 0)
})

test('the footer on the landing page links to the opt-out page', async (t) => {
  const { page } = await setup(t)
  await page.goto(app + '/')
  await page.getByRole('contentinfo').getByRole('link', { name: 'Opt out', exact: true }).first().click()
  await page.waitForURL('**/opt-out')
})

test('the Data page shows the opt-out and limit counts, or a plain error', async (t) => {
  const { page, state } = await setup(t, { profile: completedProfile() })
  await page.goto(app + '/login')
  await login(page)
  await page.waitForURL('**/app')
  await page.goto(app + '/app/data')
  const section = page.getByRole('region', { name: 'Protecting founders' })
  await section.getByText('No founder hears from more than 3 different students in 30 days').waitFor()
  assert.deepEqual(await section.locator('dd').allTextContents(), ['4', '1', '3', '2'])
  state.summaryFail = true
  await page.goto(app + '/app/data')
  await page.getByRole('alert').getByText('We couldn’t load these numbers. Reload to try again.').waitFor()
})
