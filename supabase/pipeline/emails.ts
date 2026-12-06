/**
 * Finds and checks founder email addresses. Runs on a laptop, not in the cloud:
 * cloud hosts block outbound port 25, which the mailbox check needs.
 *
 *   node supabase/pipeline/emails.ts [--limit 100] [--slug acme] [--no-smtp] [--force] [--dry]
 *
 * For each founder:
 *   1. Read the company's own contact, about, team and careers pages (robots.txt
 *      respected, one request a second) for addresses it publishes.
 *   2. Look up the domain's mail servers; none means the address cannot work.
 *   3. Learn the naming pattern from a published personal address, if there is one.
 *   4. Ask the mail server whether each likely address exists (RCPT TO, then QUIT:
 *      no message is ever sent). One random address per domain tells us whether
 *      the server accepts everything.
 *   5. Keep the best address with its status, confidence and evidence.
 *
 * Needs STANDOUT_SUPABASE_URL and STANDOUT_SECRET_KEY (read from supabase/.env.test
 * when not in the environment). Nothing is written to the repo.
 */
import { readFileSync } from 'node:fs'
import { resolveMx } from 'node:dns/promises'
import { hostname } from 'node:os'
import { createConnection } from 'node:net'
import { randomBytes } from 'node:crypto'
import { parseName } from '../functions/_shared/emails/names.ts'
import { candidates, patternOf, type PatternId } from '../functions/_shared/emails/patterns.ts'
import { classifyRcpt, parseReply, type Rcpt } from '../functions/_shared/emails/smtp.ts'
import { best, judge, type Verdict } from '../functions/_shared/emails/score.ts'
import { extractEmails, providerOf, robotsAllows, type Provider } from '../functions/_shared/emails/published.ts'

const args = process.argv.slice(2)
const flag = (name: string) => args.includes(`--${name}`)
const option = (name: string, fallback: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : fallback }

const env = { ...readEnvFile(new URL('../.env.test', import.meta.url)), ...process.env } as Record<string, string | undefined>
const url = env.STANDOUT_SUPABASE_URL
const secret = env.STANDOUT_SECRET_KEY
if (!url || !secret) throw new Error('Set STANDOUT_SUPABASE_URL and STANDOUT_SECRET_KEY (supabase/.env.test)')
const USER_AGENT = 'StandoutBot/1.0 (+https://github.com/darved2305/Standout; student project)'
const HELO = env.SMTP_HELO ?? hostname()
const MAIL_FROM = env.SMTP_PROBE_FROM ?? `verify@${HELO.includes('.') ? HELO : 'example.com'}`
const MAX_RCPT_PER_DOMAIN = 10
const PAGES = ['/', '/contact', '/contact-us', '/about', '/team', '/careers']

function readEnvFile(file: URL) {
  try {
    return Object.fromEntries(readFileSync(file, 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
  } catch { return {} }
}
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function rest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: secret!, authorization: `Bearer ${secret}`, 'content-type': 'application/json', prefer: 'return=minimal', ...(init.headers ?? {}) },
  })
  if (!response.ok) throw new Error(`${path}: ${response.status} ${await response.text()}`)
  return (response.status === 204 || init.method === 'POST' || init.method === 'PATCH' || init.method === 'DELETE' ? null : await response.json()) as T
}

/* Web pages ------------------------------------------------------------------ */

async function fetchText(target: string): Promise<{ status: number; body: string } | null> {
  try {
    const response = await fetch(target, { headers: { 'user-agent': USER_AGENT, accept: 'text/html,text/plain' }, signal: AbortSignal.timeout(10000), redirect: 'follow' })
    const type = response.headers.get('content-type') ?? ''
    if (!response.ok || !/text\/|html|xml/i.test(type)) return { status: response.status, body: '' }
    return { status: response.status, body: (await response.text()).slice(0, 600_000) }
  } catch { return null }
}

async function readPublished(domain: string): Promise<{ emails: Map<string, string>; pages: number }> {
  const emails = new Map<string, string>() // address -> page it was on
  const origin = `https://${domain}`
  const robots = (await fetchText(`${origin}/robots.txt`))
  const robotsText = robots && robots.status === 200 ? robots.body : null
  let pages = 0
  for (const path of PAGES) {
    if (!robotsAllows(robotsText, path)) continue
    await sleep(1000)
    const page = await fetchText(origin + path)
    if (!page || page.status === 403 || page.status === 429) { if (page) break; continue }
    if (!page.body) continue
    pages++
    for (const email of extractEmails(page.body, domain)) if (!emails.has(email)) emails.set(email, origin + path)
  }
  return { emails, pages }
}

/* Mail servers --------------------------------------------------------------- */

async function mailServers(domain: string): Promise<string[]> {
  try {
    return (await resolveMx(domain)).sort((a, b) => a.priority - b.priority).map((r) => r.exchange.replace(/\.$/, '').toLowerCase()).filter(Boolean)
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENODATA' || code === 'ENOTFOUND') return []
    throw error
  }
}

type Probe = { reached: boolean; results: Map<string, Rcpt> }

/** One connection, one MAIL FROM, a few RCPT TO, then QUIT. Nothing is sent after RCPT. */
async function probe(host: string, addresses: string[]): Promise<Probe> {
  const results = new Map<string, Rcpt>()
  return await new Promise<Probe>((resolve) => {
    const socket = createConnection({ host, port: 25 })
    let buffer = ''
    let waiting: ((reply: { code: number; text: string } | null) => void) | null = null
    let done = false
    const finish = (reached: boolean) => { if (done) return; done = true; socket.destroy(); waiting?.(null); resolve({ reached, results }) }
    socket.setEncoding('utf8')
    socket.setTimeout(20000, () => finish(results.size > 0))
    socket.on('error', () => finish(results.size > 0))
    socket.on('close', () => finish(results.size > 0))
    const take = () => {
      const reply = parseReply(buffer)
      // A reply is complete when its last line has a space after the code.
      if (reply && /(^|\n)\d{3}( [^\n]*)?\r?\n$/.test(buffer)) { buffer = ''; const w = waiting; waiting = null; w?.(reply) }
    }
    socket.on('data', (chunk: string) => { buffer += chunk; take() })
    const next = () => new Promise<{ code: number; text: string } | null>((r) => { waiting = r; take() })
    const send = async (line: string) => { socket.write(`${line}\r\n`); return await next() }
    void (async () => {
      const banner = await next()
      if (!banner || banner.code !== 220) return finish(false)
      const ehlo = await send(`EHLO ${HELO}`)
      if (!ehlo || ehlo.code !== 250) return finish(false)
      const from = await send(`MAIL FROM:<${MAIL_FROM}>`)
      if (!from || from.code !== 250) return finish(false)
      for (const address of addresses) {
        const reply = await send(`RCPT TO:<${address}>`)
        if (!reply) return finish(results.size > 0)
        results.set(address, classifyRcpt(reply.code, reply.text))
        await sleep(400)
      }
      socket.write('QUIT\r\n')
      finish(true)
    })()
  })
}

/* Per-domain work ------------------------------------------------------------ */

type DomainInfo = {
  domain: string; mx: string[]; provider: Provider; published: Map<string, string>; pages: number
  catchAll: boolean | null; smtpReachable: boolean | null; rcptBudget: number
}
const domains = new Map<string, Promise<DomainInfo>>()

function inspectDomain(domain: string, useSmtp: boolean): Promise<DomainInfo> {
  let cached = domains.get(domain)
  if (!cached) {
    cached = (async () => {
      const mx = await mailServers(domain).catch(() => [] as string[])
      const info: DomainInfo = { domain, mx, provider: providerOf(mx), published: new Map(), pages: 0, catchAll: null, smtpReachable: null, rcptBudget: MAX_RCPT_PER_DOMAIN }
      if (mx.length === 0) return info
      const published = await readPublished(domain)
      info.published = published.emails
      info.pages = published.pages
      if (useSmtp) {
        const random = `zq${randomBytes(6).toString('hex')}@${domain}`
        const result = await probe(mx[0], [random])
        info.smtpReachable = result.reached
        const verdict = result.results.get(random)
        info.catchAll = verdict === 'accepted' ? true : verdict === 'rejected' ? false : null
        info.rcptBudget -= result.results.size
      }
      return info
    })()
    domains.set(domain, cached)
  }
  return cached
}

type Founder = { id: string; full_name: string; startup_id: string; startups: { slug: string; domain: string | null; is_hiring: boolean } }
type Found = { email: string; pattern: PatternId | null; verdict: Verdict; rcpt: Rcpt | null; evidence: string | null }

async function findFor(founder: Founder, info: DomainInfo, learned: PatternId | null, useSmtp: boolean): Promise<Found[]> {
  const name = parseName(founder.full_name)
  if (!name) return []
  const domain = info.domain
  const noMx = info.mx.length === 0
  const list = candidates(name, learned, 4)

  // Ask the mail server about the first few addresses, unless its answer can't mean anything.
  const toAsk = !useSmtp || noMx || info.smtpReachable === false || info.catchAll === true ? [] : list.map((c) => `${c.local}@${domain}`).slice(0, Math.max(0, Math.min(list.length, info.rcptBudget)))
  let rcpts = new Map<string, Rcpt>()
  if (toAsk.length) {
    const result = await probe(info.mx[0], toAsk)
    rcpts = result.results
    info.rcptBudget -= toAsk.length
  }

  return list.map((c) => {
    const email = `${c.local}@${domain}`
    const rcpt = rcpts.get(email) ?? null
    const verdict = judge({
      noMx,
      published: info.published.has(email),
      patternCorroborated: learned !== null && c.pattern === learned && !info.published.has(email),
      rcpt,
      catchAll: info.catchAll === true,
    })
    return { email, pattern: c.pattern, verdict, rcpt, evidence: info.published.get(email) ?? null }
  })
}

async function main() {
  const limit = Number(option('limit', '100'))
  const slug = option('slug', '')
  const useSmtp = !flag('no-smtp')
  const filter = slug ? `&startups.slug=eq.${encodeURIComponent(slug)}` : ''
  const rows = await rest<Founder[]>(`startup_founders?select=id,full_name,startup_id,startups!inner(slug,domain,is_hiring)&is_active=eq.true&startups.status=eq.active&startups.domain=not.is.null${filter}&limit=2000`)
  const checked = flag('force') ? [] : await rest<{ founder_id: string; checked_at: string }[]>(`founder_emails?select=founder_id,checked_at&checked_at=gt.${new Date(Date.now() - 30 * 86400e3).toISOString()}&is_best=eq.true&limit=5000`)
  const fresh = new Set(checked.map((c) => c.founder_id))
  // Hiring companies first: those are the founders students will write to.
  const todo = rows.filter((f) => !fresh.has(f.id) && parseName(f.full_name)).sort((a, b) => Number(b.startups.is_hiring) - Number(a.startups.is_hiring)).slice(0, limit)
  console.log(`founders: ${rows.length}, already checked: ${fresh.size}, to do: ${todo.length}, smtp: ${useSmtp}, helo: ${HELO}`)

  const byStartup = new Map<string, Founder[]>()
  for (const f of todo) byStartup.set(f.startup_id, [...(byStartup.get(f.startup_id) ?? []), f])
  const tally: Record<string, number> = { verified: 0, likely: 0, risky: 0, unknown: 0, invalid: 0 }
  const providers: Record<string, number> = {}
  let processed = 0

  const queue = [...byStartup.values()]
  const worker = async () => {
    for (let group = queue.shift(); group; group = queue.shift()) {
      const domain = group[0].startups.domain!
      try {
        const info = await inspectDomain(domain, useSmtp)
        providers[info.provider] = (providers[info.provider] ?? 0) + 1
        // Learn the domain's pattern from published personal addresses that belong to a known founder.
        const everyone = await rest<{ full_name: string }[]>(`startup_founders?select=full_name&startup_id=eq.${group[0].startup_id}&is_active=eq.true`)
        let learned: PatternId | null = null
        for (const person of everyone) {
          const parsed = parseName(person.full_name)
          if (!parsed) continue
          for (const address of info.published.keys()) { const found = patternOf(address.split('@')[0], parsed); if (found && !learned) learned = found }
        }
        for (const founder of group) {
          const found = await findFor(founder, info, learned, useSmtp)
          const top = best(found.map((f) => ({ ...f })))
          if (!top) continue
          // A pattern the server confirmed for one founder is the best guess for the rest of the team.
          if (top.verdict.status === 'verified' && top.pattern && !learned) learned = top.pattern
          tally[top.verdict.status]++
          processed++
          console.log(`${founder.startups.slug.padEnd(28)} ${founder.full_name.slice(0, 24).padEnd(24)} ${top.email.padEnd(40)} ${top.verdict.status.padEnd(8)} ${top.verdict.method}${top.rcpt ? `/${top.rcpt}` : ''} [${info.provider}${info.catchAll ? ', catch-all' : ''}]`)
          if (flag('dry')) continue
          await rest(`founder_emails?founder_id=eq.${founder.id}`, { method: 'PATCH', body: JSON.stringify({ is_best: false }) })
          await rest('founder_emails?on_conflict=founder_id,email', {
            method: 'POST', headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
            body: JSON.stringify(found.map((f) => ({
              founder_id: founder.id, email: f.email, status: f.verdict.status, confidence: f.verdict.confidence, method: f.verdict.method,
              pattern: f.pattern, evidence_url: f.evidence, rcpt: f.rcpt, is_best: f.email === top.email, checked_at: new Date().toISOString(),
            }))),
          })
        }
        if (!flag('dry')) await rest('email_domains?on_conflict=domain', {
          method: 'POST', headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify([{ domain, has_mx: info.mx.length > 0, mx_hosts: info.mx.slice(0, 5), provider: info.provider, catch_all: info.catchAll, smtp_reachable: info.smtpReachable, published: [...info.published.entries()].slice(0, 30).map(([email, page]) => ({ email, page })), pattern: learned, pages_read: info.pages, checked_at: new Date().toISOString() }]),
        })
      } catch (error) {
        console.log(`${group[0].startups.slug}: skipped (${(error as Error).message.slice(0, 120)})`)
      }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()])
  console.log(JSON.stringify({ processed, tally, providers }))
}

await main()
