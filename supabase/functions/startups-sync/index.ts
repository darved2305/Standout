import { createClient } from 'npm:@supabase/supabase-js@2'
import { log } from '../_shared/log.ts'
import {
  boardJobs, boardMatches, boardSlugs, boardUrl, fromYcOss, ycCompanyDetails, ycJobs, ycPageProps,
  type Job, type ListedStartup,
} from '../_shared/startups/sources.ts'

/**
 * POST /functions/v1/startups-sync   (header x-sync-secret; runs every 10 minutes from pg_cron)
 *
 * 1. Company list: when yc-oss publishes a new build, every Indian YC company is
 *    upserted with its current status. Inactive, acquired and public companies
 *    are kept but never shown.
 * 2. Details: the active companies synced longest ago get their founders and
 *    open roles refreshed from their YC pages and their own job boards. A role
 *    is closed only when its source answered and no longer lists it.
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

type Due = { id: string; slug: string; domain: string | null; source_url: string | null; ats_provider: string | null; ats_slug: string | null; ats_checked_at: string | null; is_hiring: boolean }

async function findBoard(company: Due): Promise<{ provider: 'greenhouse' | 'lever' | 'ashby'; slug: string; jobs: Job[] } | null> {
  // All candidate boards are checked at once; the first match in priority order wins.
  const candidates = boardSlugs(company.slug, company.domain).flatMap((slug) => (['greenhouse', 'lever', 'ashby'] as const).map((provider) => ({ provider, slug })))
  const results = await Promise.all(candidates.map(async ({ provider, slug }) => {
    try {
      const response = await get(boardUrl(provider, slug), 8000)
      if (!response.ok) return null
      const jobs = boardJobs(provider, await response.json())
      return boardMatches(jobs) ? { provider, slug, jobs } : null
    } catch { return null }
  }))
  return results.find((result) => result !== null) ?? null
}

async function syncCompany(company: Due, runStarted: string) {
  const result = { founders: 0, jobs: 0, closed: 0, board: null as string | null }
  const pageUrl = company.source_url ?? `https://www.ycombinator.com/companies/${company.slug}`

  const pageResponse = await get(pageUrl)
  if (!pageResponse.ok) throw new Error(`company page ${pageResponse.status}`)
  const props = ycPageProps(await pageResponse.text())
  if (!props) throw new Error('company page had no data')
  const { founders, patch } = ycCompanyDetails(props)
  await sleep(PAGE_GAP_MS)

  // Sources that answered this run; only their missing roles get closed.
  const answered = new Set<Job['source']>()
  let jobs: Job[] = []
  const jobsResponse = await get(`${pageUrl.replace(/\/$/, '')}/jobs`)
  if (jobsResponse.ok) {
    const jobProps = ycPageProps(await jobsResponse.text())
    if (jobProps) { jobs = ycJobs(jobProps, pageUrl); answered.add('yc') }
  }

  let atsProvider = company.ats_provider
  let atsSlug = company.ats_slug
  let atsChecked = company.ats_checked_at
  const stale = !atsChecked || Date.now() - new Date(atsChecked).getTime() > BOARD_RECHECK_DAYS * 86400_000
  if (atsProvider && atsProvider !== 'none' && atsSlug) {
    try {
      const response = await get(boardUrl(atsProvider as 'greenhouse' | 'lever' | 'ashby', atsSlug), 15000)
      if (response.ok) { jobs.push(...boardJobs(atsProvider as 'greenhouse' | 'lever' | 'ashby', await response.json())); answered.add(atsProvider as Job['source']) }
      else if (response.status === 404) { atsProvider = null; atsSlug = null }
    } catch { /* keep the board; retry next run */ }
  } else if (stale) {
    const board = await findBoard(company)
    atsChecked = new Date().toISOString()
    if (board) { atsProvider = board.provider; atsSlug = board.slug; jobs.push(...board.jobs); answered.add(board.provider) }
    else atsProvider = 'none'
  }
  result.board = atsProvider

  if (founders.length) {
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
    const batch = Math.min(Math.max(Number(options.batch) || BATCH, 1), 60)
    const { data: due, error } = await admin.from('startups')
      .select('id, slug, domain, source_url, ats_provider, ats_slug, ats_checked_at, is_hiring')
      .eq('status', 'active').order('details_synced_at', { ascending: true, nullsFirst: true }).limit(batch)
    if (error) throw new Error(error.message)
    for (const company of due ?? []) {
      if (Date.now() - started > RUN_BUDGET_MS) { stats.stopped_early = true; break }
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
