import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseName } from './names.ts'
import { applyPattern, candidates, isRoleAddress, patternOf } from './patterns.ts'
import { classifyRcpt, parseReply } from './smtp.ts'
import { best, judge, sendPolicy } from './score.ts'

test('names: honorifics, initials, accents and suffixes', () => {
  assert.deepEqual(parseName('Dr. Ananya Iyer'), { first: 'ananya', last: 'iyer' })
  assert.deepEqual(parseName('R. Karthik'), { first: 'karthik', last: null })
  assert.deepEqual(parseName('Karthik R'), { first: 'karthik', last: null })
  assert.deepEqual(parseName('José Álvarez Jr.'), { first: 'jose', last: 'alvarez' })
  assert.deepEqual(parseName("Shaun O'Brien"), { first: 'shaun', last: 'obrien' })
  assert.deepEqual(parseName('Mary-Anne Kapoor (CEO)'), { first: 'maryanne', last: 'kapoor' })
  assert.deepEqual(parseName('  Aditi   Rao   Singh '), { first: 'aditi', last: 'singh' })
  assert.deepEqual(parseName('Ravi'), { first: 'ravi', last: null })
})

test('names that cannot be turned into an address give null, never a guess', () => {
  for (const bad of ['', '   ', 'राहुल शर्मा', '李雷', '123', 'A. B.', '!!!', 'Dr.', null as never, 42 as never]) assert.equal(parseName(bad), null, String(bad))
})

test('patterns: candidates are ordered, deduplicated and need a last name where they use one', () => {
  const name = { first: 'ananya', last: 'iyer' }
  assert.deepEqual(candidates(name).map((c) => c.local), ['ananya', 'ananya.iyer', 'aiyer', 'ananyaiyer'])
  assert.deepEqual(candidates(name, 'flast', 2).map((c) => c.local), ['aiyer', 'ananya'])
  assert.deepEqual(candidates({ first: 'ravi', last: null }).map((c) => c.local), ['ravi'])
  assert.equal(applyPattern('first.last', { first: 'ravi', last: null }), null)
  assert.equal(patternOf('ananya.iyer', name), 'first.last')
  assert.equal(patternOf('AIYER', name), 'flast')
  assert.equal(patternOf('someone', name), null)
})

test('patterns: a one-letter name cannot make an invalid local part', () => {
  assert.deepEqual(candidates({ first: 'ab', last: 'cd' }, null, 10).every((c) => /^[a-z0-9][a-z0-9._-]*$/.test(c.local)), true)
})

test('role addresses are told apart from people', () => {
  for (const local of ['hello', 'Careers', 'info', 'no-reply']) assert.equal(isRoleAddress(local), true)
  for (const local of ['ananya', 'ananya.iyer']) assert.equal(isRoleAddress(local), false)
})

test('SMTP replies: multi-line parsing and garbage', () => {
  assert.deepEqual(parseReply('250-mx.example.com\r\n250-SIZE 100\r\n250 OK\r\n'), { code: 250, text: 'OK' })
  assert.deepEqual(parseReply('550 5.1.1 The email account does not exist'), { code: 550, text: '5.1.1 The email account does not exist' })
  assert.deepEqual(parseReply('250'), { code: 250, text: '' })
  assert.equal(parseReply(''), null)
  assert.equal(parseReply('hello world'), null)
  assert.equal(parseReply('250-still talking'), null)
})

test('RCPT classification: unknown user is a rejection; policy and blocklists are not', () => {
  assert.equal(classifyRcpt(250, 'OK'), 'accepted')
  assert.equal(classifyRcpt(550, '5.1.1 The email account that you tried to reach does not exist'), 'rejected')
  assert.equal(classifyRcpt(550, '5.1.1 <x@y.com>: Recipient address rejected: User unknown'), 'rejected')
  assert.equal(classifyRcpt(550, '5.7.1 Service unavailable; client host blocked using Spamhaus PBL'), 'blocked')
  assert.equal(classifyRcpt(550, '5.7.1 Relay access denied'), 'blocked')
  assert.equal(classifyRcpt(550, '5.1.1 User unknown, but our policy blocks your IP'), 'blocked')
  assert.equal(classifyRcpt(451, '4.7.1 Greylisted, try again later'), 'temporary')
  assert.equal(classifyRcpt(421, 'Service not available'), 'temporary')
  assert.equal(classifyRcpt(554, '5.7.1 rejected'), 'blocked')
})

test('verdicts follow the evidence and never overclaim', () => {
  const base = { noMx: false, published: false, patternCorroborated: false, rcpt: null, catchAll: false } as const
  assert.equal(judge({ ...base, noMx: true, published: true }).status, 'invalid')
  assert.equal(judge({ ...base, published: true }).status, 'verified')
  assert.equal(judge({ ...base, rcpt: 'accepted' }).status, 'verified')
  assert.equal(judge({ ...base, rcpt: 'accepted', catchAll: true }).status, 'risky')
  assert.equal(judge({ ...base, rcpt: 'accepted', catchAll: true, patternCorroborated: true }).status, 'likely')
  assert.equal(judge({ ...base, rcpt: 'rejected' }).status, 'invalid')
  assert.equal(judge({ ...base, rcpt: 'rejected', catchAll: true }).status, 'risky')
  assert.equal(judge({ ...base, rcpt: 'blocked' }).status, 'unknown')
  assert.equal(judge({ ...base, rcpt: 'temporary', patternCorroborated: true }).status, 'likely')
  assert.equal(judge(base).status, 'unknown')
  assert.ok(judge({ ...base, rcpt: 'accepted' }).confidence <= 0.95)
})

test('the best candidate wins; ties keep the earlier one; nothing in, nothing out', () => {
  const v = (status: 'verified' | 'likely' | 'risky' | 'unknown' | 'invalid', confidence: number) => ({ status, confidence, method: 'pattern' as const })
  assert.equal(best([{ id: 'a', verdict: v('invalid', 0) }, { id: 'b', verdict: v('verified', 0.9) }])?.id, 'b')
  assert.equal(best([{ id: 'a', verdict: v('unknown', 0.3) }, { id: 'b', verdict: v('unknown', 0.3) }])?.id, 'a')
  assert.equal(best([]), null)
})

test('send policy: only verified and likely go; risky needs a confirm', () => {
  assert.deepEqual(['verified', 'likely', 'risky', 'unknown', 'invalid'].map((s) => sendPolicy(s as never)), ['allowed', 'allowed', 'confirm', 'blocked', 'blocked'])
})

import { decodeCloudflare, extractEmails, providerOf, robotsAllows } from './published.ts'

test('published addresses: only the company’s own domain, assets and lookalikes excluded', () => {
  const html = `<a href="mailto:Hello@Acme.in">x</a> priya.nair@acme.in. Write to jobs@mail.acme.in
    <img src="logo@2x.png"> someone@gmail.com fake@notacme.in team@acme.in.evil.com <a>asha&#64;acme.in</a>`
  assert.deepEqual(extractEmails(html, 'acme.in').sort(), ['asha@acme.in', 'hello@acme.in', 'jobs@mail.acme.in', 'priya.nair@acme.in'])
  assert.deepEqual(extractEmails('no addresses here', 'acme.in'), [])
  assert.deepEqual(extractEmails('', 'acme.in'), [])
})

test('Cloudflare-protected addresses are decoded and bad values are refused', () => {
  const key = 0x42
  const hex = [key, ...[...'ceo@acme.in'].map((c) => c.charCodeAt(0) ^ key)].map((n) => n.toString(16).padStart(2, '0')).join('')
  assert.equal(decodeCloudflare(hex), 'ceo@acme.in')
  assert.deepEqual(extractEmails(`<a data-cfemail="${hex}">[email protected]</a>`, 'acme.in'), ['ceo@acme.in'])
  assert.equal(decodeCloudflare('zz'), null)
  assert.equal(decodeCloudflare('abc'), null)
})

test('robots.txt: the most specific rule wins and our own agent block is honoured', () => {
  const robots = 'User-agent: *\nDisallow: /private\nAllow: /private/open\nDisallow: /*.pdf$\n# c\nUser-agent: standoutbot\nDisallow: /about'
  assert.equal(robotsAllows(robots, '/team'), true)
  assert.equal(robotsAllows(robots, '/about'), false)
  assert.equal(robotsAllows(robots, '/private/x'), true, 'a rule naming us replaces the * group')
  assert.equal(robotsAllows('User-agent: *\nDisallow: /private\nAllow: /private/open', '/private/open/a'), true)
  assert.equal(robotsAllows('User-agent: *\nDisallow: /private\nAllow: /private/open', '/private/other'), false)
  assert.equal(robotsAllows('User-agent: *\nDisallow: /', '/team'), false)
  assert.equal(robotsAllows('User-agent: *\nDisallow:', '/team'), true)
  assert.equal(robotsAllows(null, '/team'), true)
  assert.equal(robotsAllows('User-agent: *\nDisallow: /*.pdf$', '/a/b.pdf'), false)
  assert.equal(robotsAllows('User-agent: *\nDisallow: /*.pdf$', '/a/b.pdfx'), true)
})

test('mail providers are recognised from MX hosts', () => {
  assert.equal(providerOf(['aspmx.l.google.com']), 'google')
  assert.equal(providerOf(['acme-in.mail.protection.outlook.com']), 'microsoft')
  assert.equal(providerOf(['mx.zoho.in']), 'zoho')
  assert.equal(providerOf(['mxa-001.pphosted.com']), 'gateway')
  assert.equal(providerOf(['mail.acme.in']), 'other')
  assert.equal(providerOf([]), 'none')
})
