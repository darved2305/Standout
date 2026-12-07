import { createClient } from 'npm:@supabase/supabase-js@2'
import { log } from '../_shared/log.ts'
import {
  atsFromHtml, boardJobs, boardMatches, boardSlugs, boardUrl, fromYcOss, iconFromHtml, personKey, portfolioSources, ycCompanyDetails, ycJobs, ycPageProps,
  type Ats, type Founder, type Job, type ListedStartup, type PortfolioSource, type Provider,
} from '../_shared/startups/sources.ts'
import { robotsAllows } from '../_shared/emails/published.ts'

/**
 * POST /functions/v1/startups-sync   (header x-sync-secret; runs every 10 minutes from pg_cron)
 *
 * 1. Company list: when yc-oss publishes a new build, every Indian YC company is
 *    upserted with its current status. Inactive, acquired and public companies
 *    are kept but never shown.
 * 2. Portfolio: Indian companies from a venture firm's public portfolio (Peak XV, Stellaris) are added with their
 *    founders. Pages already read are skipped for a week.
 * 3. Details: the active companies synced longest ago get their founders and
 *    open roles refreshed from their YC pages and their own job boards (found by
 *    the career link on their site, or by name). A role is closed only when its
 *    source answered and no longer lists it.
 *
 * Every step can be retried, and each run is recorded in sync_runs.
 */

const USER_AGENT = 'StandoutBot/1.0 (+https://github.com/darved2305/Standout; student project)'
const RUN_BUDGET_MS = 110_000
const BATCH = 20
const PAGE_GAP_MS = 900
const BOARD_RECHECK_DAYS = 7

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function get(url: string, timeoutMs = 20000): Promise<Response> {
  // YC pages answer 404 to clients that prefer JSON, so pages ask for HTML and APIs for JSON.
  const accept = url.includes('ycombinator.com/companies') ? 'text/html' : 'application/json'
  return await fetch(url, { headers: { 'user-agent': USER_AGENT, accept }, signal: AbortSignal.timeout(timeoutMs) })
}

function safeEqual(a: string, b: string) {
  if (!a || a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function syncList(stats: Record<string, unknown>, force: boolean) {
  const meta = await (await get('https://yc-oss.github.io/api/meta.json')).json() as { last_updated?: string }
  const { data: last } = await admin.from('sync_runs').select('stats').eq('job', 'startups').eq('stats->>list', 'updated')
    .order('started_at', { ascending: false }).limit(1).maybeSingle()
  stats.yc_last_updated = meta.last_updated
  if (!force && last?.stats?.yc_last_updated === meta.last_updated) { stats.list = 'unchanged'; return }
  const response = await get('https://yc-oss.github.io/api/companies/all.json', 60000)
  if (!response.ok) throw new Error(`yc-oss list returned ${response.status}`)
  const listed = ((await response.json()) as Record<string, unknown>[]).map(fromYcOss).filter((row): row is ListedStartup => row !== null)
  // Slugs are unique across sources; a renamed company keeps its source_id.
  // is_hiring is set from the roles we actually find, not from the list's flag.
  const rows = listed.map(({ is_hiring: _flag, ...row }) => ({ ...row, list_synced_at: new Date().toISOString(), updated_at: new Date().toISOString() }))
  const { error } = await admin.from('startups').upsert(rows, { onConflict: 'source,source_id' })
  if (error) throw new Error(`startup upsert failed: ${error.message}`)
  stats.list = 'updated'
  stats.listed = listed.length
  stats.listed_active = listed.filter((row) => row.status === 'active').length
}


const PORTFOLIO_BUDGET_MS = 20_000
const PORTFOLIO_RECHECK_DAYS = 7

/**
 * Adds Indian companies from a venture firm's public portfolio. A company already
 * known by its domain only gains founders and a backer. Each source keeps its
 * own list of pages read, so every run continues where the last one stopped.
 */
async function syncPortfolio(stats: Record<string, unknown>, started: number) {
  const failures: string[] = []
  for (const [key, source] of Object.entries(portfolioSources) as [PortfolioSource, (typeof portfolioSources)[PortfolioSource]][]) {
    if (Date.now() - started > RUN_BUDGET_MS * 0.7) break
    try { await syncPortfolioSource(key, source, stats, started) } catch (failure) { failures.push(`${key}: ${(failure as Error).message}`) }
  }
  if (failures.length) throw new Error(failures.join('; '))
}

async function syncPortfolioSource(sourceKey: PortfolioSource, source: (typeof portfolioSources)[PortfolioSource], stats: Record<string, unknown>, started: number) {
  const sitemap = await get(source.sitemap, 30000)
  if (!sitemap.ok) throw new Error(`${sourceKey} sitemap returned ${sitemap.status}`)
  const slugs = source.slugs(await sitemap.text())
  const { data: read } = await admin.from('source_pages').select('key, fetched_at, outcome').eq('source', sourceKey).limit(5000)
  const fresh = new Set((read ?? []).filter((row) => row.outcome !== 'failed' && Date.now() - Date.parse(row.fetched_at) < PORTFOLIO_RECHECK_DAYS * 86400_000).map((row) => row.key))
  const todo = slugs.filter((slug) => !fresh.has(slug))
  stats[`${sourceKey}_listed`] = slugs.length
  stats[`${sourceKey}_left`] = todo.length
  const portfolioStart = Date.now()
  let added = 0, merged = 0, foreign = 0, failed = 0
  for (const slug of todo) {
    if (Date.now() - portfolioStart > PORTFOLIO_BUDGET_MS || Date.now() - started > RUN_BUDGET_MS * 0.7) break
    let outcome: 'ok' | 'not_india' | 'unreadable' | 'failed' = 'ok'
    try {
      const response = await get(source.page(slug), 20000)
      if (!response.ok) throw new Error(`${sourceKey} page ${response.status}`)
      const company = source.parse(await response.text(), slug)
      if (!company) outcome = 'unreadable'
      else if (!company.regions.includes('India')) { outcome = 'not_india'; foreign++ }
      else {
        const existing = company.domain ? (await admin.from('startups').select('id, backers, linkedin_url').eq('domain', company.domain).limit(1).maybeSingle()).data : null
        let startupId = existing?.id as string | undefined
        if (existing) {
          merged++
          await admin.from('startups').update({ backers: [...new Set([...(existing.backers ?? []), source.label])], linkedin_url: existing.linkedin_url ?? company.linkedin_url }).eq('id', existing.id)
        } else {
          const taken = (await admin.from('startups').select('id').eq('slug', company.slug).maybeSingle()).data
          const row = {
            source: sourceKey, source_id: company.slug, slug: taken ? `${company.slug}-${sourceKey.slice(0, 2)}` : company.slug, name: company.name, website: company.website, domain: company.domain,
            logo_url: company.logo_url, one_liner: company.description ? company.description.split(/(?<=[.!?])\s/)[0].slice(0, 500) : null, description: company.description,
            industry: company.industry, industries: company.industry ? [company.industry] : [], locations: 'India', year_founded: company.year_founded, stage: company.stage,
            status: 'active', backers: [source.label], source_url: source.page(company.slug), linkedin_url: company.linkedin_url,
            list_synced_at: new Date().toISOString(), updated_at: new Date().toISOString(),
          }
          const { data, error } = await admin.from('startups').upsert(row, { onConflict: 'source,source_id' }).select('id').single()
          if (error) throw new Error(`portfolio upsert failed: ${error.message}`)
          startupId = data.id
          added++
        }
        if (startupId && company.founders.length) {
          const { data: current } = await admin.from('startup_founders').select('id, full_name, linkedin_url').eq('startup_id', startupId)
          const known = new Map((current ?? []).map((f) => [personKey(f.full_name), f]))
          const fresh: Founder[] = []
          for (const founder of company.founders) {
            const same = known.get(personKey(founder.full_name))
            if (!same) { fresh.push(founder); known.set(personKey(founder.full_name), { id: '', full_name: founder.full_name, linkedin_url: founder.linkedin_url }) }
            else if (same.id && !same.linkedin_url && founder.linkedin_url) await admin.from('startup_founders').update({ linkedin_url: founder.linkedin_url }).eq('id', same.id)
          }
          const unique = [...new Map(fresh.map((f) => [f.source_id, f])).values()]
          if (unique.length) {
            const { error } = await admin.from('startup_founders').upsert(unique.map((f) => ({ ...f, source: sourceKey, startup_id: startupId, is_active: true, last_seen_at: new Date().toISOString() })), { onConflict: 'startup_id,source_id' })
            if (error) throw new Error(`portfolio founder upsert failed: ${error.message}`)
          }
        }
      }
    } catch (failure) {
      outcome = 'failed'; failed++
      log('warn', 'portfolio_page_failed', { slug, error: (failure as Error).message })
    }
    await admin.from('source_pages').upsert({ source: sourceKey, key: slug, outcome, fetched_at: new Date().toISOString() })
    await sleep(PAGE_GAP_MS)
  }
  for (const [name, value] of Object.entries({ added, merged, not_india: foreign, failed })) stats[`${sourceKey}_${name}`] = value
  if (failed) throw new Error(`${failed} ${sourceKey} pages failed`)
}

type Due = { id: string; source: string; slug: string; domain: string | null; logo_url: string | null; source_url: string | null; ats_provider: string | null; ats_slug: string | null; ats_checked_at: string | null; is_hiring: boolean }

async function fetchBoard(provider: Provider, slug: string, timeoutMs = 8000): Promise<Job[] | null> {
  try {
    const response = await get(boardUrl(provider, slug), timeoutMs)
    return response.ok ? boardJobs(provider, await response.json()) : null
  } catch { return null }
}

/** The career boards a company's own site links to: its homepage first, then /careers. Respects robots.txt. */
async function linkedBoards(domain: string): Promise<Ats[]> {
  try {
    const robots = await fetch(`https://${domain}/robots.txt`, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(6000) })
    const rules = robots.ok ? (await robots.text()).slice(0, 100_000) : null
    for (const path of ['/', '/careers', '/jobs']) {
      if (!robotsAllows(rules, path)) continue
      const page = await fetch(`https://${domain}${path}`, { headers: { 'user-agent': USER_AGENT, accept: 'text/html' }, signal: AbortSignal.timeout(10000), redirect: 'follow' }).catch(() => null)
      const found = page?.ok ? atsFromHtml((await page.text()).slice(0, 800_000)) : []
      if (found.length) return found
      await sleep(500)
    }
  } catch { /* unreachable site: fall back to guessing */ }
  return []
}

/** A logo from the company's own homepage, for companies no directory gives one for. Respects robots.txt. */
async function siteLogo(domain: string): Promise<string | null> {
  try {
    const robots = await fetch(`https://${domain}/robots.txt`, { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(6000) })
    if (!robotsAllows(robots.ok ? (await robots.text()).slice(0, 100_000) : null, '/')) return null
    const page = await fetch(`https://${domain}/`, { headers: { 'user-agent': USER_AGENT, accept: 'text/html' }, signal: AbortSignal.timeout(10000), redirect: 'follow' })
    return page.ok ? iconFromHtml(await page.text(), page.url) : null
  } catch { return null }
}

async function findBoard(company: Due): Promise<{ provider: Provider; slug: string; jobs: Job[] } | null> {
  // 1. A board the company links to itself is theirs, whatever the jobs' locations.
  if (company.domain) {
    for (const ats of await linkedBoards(company.domain)) {
      const jobs = await fetchBoard(ats.provider, ats.slug)
      if (jobs && jobs.length) return { provider: ats.provider, slug: ats.slug, jobs }
    }
  }
  // 2. Otherwise guess from the name; a guessed board must have an opening in India so a same-named foreign company isn't attached.
  const candidates = boardSlugs(company.slug, company.domain).flatMap((slug) => (['greenhouse', 'lever', 'ashby'] as const).map((provider) => ({ provider, slug })))
  const results = await Promise.all(candidates.map(async ({ provider, slug }) => {
    const jobs = await fetchBoard(provider, slug)
    return jobs && boardMatches(jobs) ? { provider, slug, jobs } : null
  }))
  return results.find((result) => result !== null) ?? null
}

async function syncCompany(company: Due, runStarted: string) {
  const result = { founders: 0, jobs: 0, closed: 0, board: null as string | null }
  const isYc = company.source === 'yc'
  const pageUrl = company.source_url ?? `https://www.ycombinator.com/companies/${company.slug}`
  let founders: Founder[] = []
  let patch: Record<string, string | number | null> = {}

  // Sources that answered this run; only their missing roles get closed.
  const answered = new Set<Job['source']>()
  let jobs: Job[] = []
  if (isYc) {
    const pageResponse = await get(pageUrl)
    if (!pageResponse.ok) throw new Error(`company page ${pageResponse.status}`)
    const props = ycPageProps(await pageResponse.text())
    if (!props) throw new Error('company page had no data')
    ;({ founders, patch } = ycCompanyDetails(props))
    await sleep(PAGE_GAP_MS)
    const jobsResponse = await get(`${pageUrl.replace(/\/$/, '')}/jobs`)
    if (jobsResponse.ok) {
      const jobProps = ycPageProps(await jobsResponse.text())
      if (jobProps) { jobs = ycJobs(jobProps, pageUrl); answered.add('yc') }
    }
  }

  let atsProvider = company.ats_provider
  let atsSlug = company.ats_slug
  let atsChecked = company.ats_checked_at
  const stale = !atsChecked || Date.now() - new Date(atsChecked).getTime() > BOARD_RECHECK_DAYS * 86400_000
  if (atsProvider && atsProvider !== 'none' && atsSlug) {
    try {
      const response = await get(boardUrl(atsProvider as Provider, atsSlug), 15000)
      if (response.ok) { jobs.push(...boardJobs(atsProvider as Provider, await response.json())); answered.add(atsProvider as Job['source']) }
      else if (response.status === 404) { atsProvider = null; atsSlug = null }
    } catch { /* keep the board; retry next run */ }
  } else if (stale) {
    const board = await findBoard(company)
    atsChecked = new Date().toISOString()
    if (board) { atsProvider = board.provider; atsSlug = board.slug; jobs.push(...board.jobs); answered.add(board.provider as Job['source']) }
    else atsProvider = 'none'
  }
  result.board = atsProvider
  if (!company.logo_url && !patch.logo_url && company.domain) patch.logo_url = await siteLogo(company.domain)

  if (isYc && founders.length) {
    const { error } = await admin.from('startup_founders').upsert(
      founders.map((f) => ({ ...f, startup_id: company.id, is_active: true, last_seen_at: runStarted })), { onConflict: 'startup_id,source_id' })
    if (error) throw new Error(`founder upsert failed: ${error.message}`)
    await admin.from('startup_founders').update({ is_active: false }).eq('startup_id', company.id).lt('last_seen_at', runStarted)
  }
  result.founders = founders.length

  const unique = [...new Map(jobs.map((job) => [`${job.source}:${job.external_id}`, job])).values()]
  if (unique.length) {
    const { error } = await admin.from('startup_jobs').upsert(
      unique.map((job) => ({ ...job, startup_id: company.id, last_seen_at: runStarted, closed_at: null })), { onConflict: 'startup_id,source,external_id' })
    if (error) throw new Error(`job upsert failed: ${error.message}`)
  }
  for (const source of answered) {
    const { count } = await admin.from('startup_jobs').update({ closed_at: runStarted }, { count: 'exact' })
      .eq('startup_id', company.id).eq('source', source).is('closed_at', null).lt('last_seen_at', runStarted)
    result.closed += count ?? 0
  }
  const { count: open } = await admin.from('startup_jobs').select('id', { count: 'exact', head: true }).eq('startup_id', company.id).is('closed_at', null)
  result.jobs = open ?? 0

  const { error } = await admin.from('startups').update({
    ...Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== null)),
    open_jobs: open ?? 0,
    is_hiring: (open ?? 0) > 0,
    ats_provider: atsProvider, ats_slug: atsSlug, ats_checked_at: atsChecked,
    details_synced_at: runStarted, updated_at: runStarted,
  }).eq('id', company.id)
  if (error) throw new Error(`startup update failed: ${error.message}`)
  return result
}

Deno.serve(async (request) => {
  const secret = Deno.env.get('SYNC_SECRET') ?? ''
  if (request.method !== 'POST' || !safeEqual(request.headers.get('x-sync-secret') ?? '', secret)) {
    return Response.json({ error: 'forbidden' }, { status: 403 })
  }
  const options = await request.json().catch(() => ({})) as { force_list?: boolean; batch?: number }
  const started = Date.now()
  const runStarted = new Date(started).toISOString()
  const stats: Record<string, unknown> = { companies: 0, failed: 0, founders: 0, open_jobs: 0, closed_jobs: 0, boards_found: 0 }
  const { data: run } = await admin.from('sync_runs').insert({ job: 'startups', started_at: runStarted }).select('id').single()
  let outcome: 'ok' | 'partial' | 'failed' = 'ok'
  let fatal: string | null = null

  try {
    try { await syncList(stats, options.force_list === true) } catch (failure) {
      outcome = 'partial'
      stats.list_error = (failure as Error).message
      log('warn', 'startups_list_failed', { error: (failure as Error).message })
    }
    try { await syncPortfolio(stats, started) } catch (failure) {
      outcome = 'partial'
      stats.portfolio_error = (failure as Error).message
      log('warn', 'portfolio_sync_failed', { error: (failure as Error).message })
    }
    const batch = Math.min(Math.max(Number(options.batch) || BATCH, 1), 60)
    const { data: due, error } = await admin.from('startups')
      .select('id, source, slug, domain, logo_url, source_url, ats_provider, ats_slug, ats_checked_at, is_hiring')
      .eq('status', 'active').order('details_synced_at', { ascending: true, nullsFirst: true }).limit(batch)
    if (error) throw new Error(error.message)
    for (const company of due ?? []) {
      // Board discovery can take 20 s for one company, so stop starting new ones well before the platform's limit.
      if (Date.now() - started > RUN_BUDGET_MS - 35_000) { stats.stopped_early = true; break }
      try {
        const result = await syncCompany(company as Due, new Date().toISOString())
        stats.companies = (stats.companies as number) + 1
        stats.founders = (stats.founders as number) + result.founders
        stats.open_jobs = (stats.open_jobs as number) + result.jobs
        stats.closed_jobs = (stats.closed_jobs as number) + result.closed
        if (result.board && result.board !== 'none') stats.boards_found = (stats.boards_found as number) + 1
      } catch (failure) {
        outcome = 'partial'
        stats.failed = (stats.failed as number) + 1
        log('warn', 'startup_sync_failed', { slug: (company as Due).slug, error: (failure as Error).message })
        // Push it to the back of the queue so one broken page can't block the rest.
        await admin.from('startups').update({ details_synced_at: new Date().toISOString() }).eq('id', (company as Due).id)
      }
      await sleep(PAGE_GAP_MS)
    }
  } catch (failure) {
    outcome = 'failed'
    fatal = (failure as Error).message
    log('error', 'startups_sync_failed', { error: fatal })
  }
  stats.ms = Date.now() - started
  if (run) await admin.from('sync_runs').update({ finished_at: new Date().toISOString(), outcome, stats, error: fatal?.slice(0, 1000) ?? null }).eq('id', run.id)
  log('info', 'startups_synced', { outcome, ...stats })
  return Response.json({ outcome, stats }, { status: outcome === 'failed' ? 500 : 200 })
})
