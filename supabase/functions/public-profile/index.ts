import { admin, HttpError, takeLimits } from '../_shared/http.ts'
import { log } from '../_shared/log.ts'
import { handleProblem } from '../_shared/profile/handle.ts'
import { buildJsonLd, buildPublicProfile, type PublicProfile } from '../_shared/profile/public.ts'
import type { Resume } from '../_shared/resume/schema.ts'

/**
 * GET  /functions/v1/public-profile?handle=riya-sharma   { profile, json_ld }
 * POST /functions/v1/public-profile   { handle }          counts one view for today
 *
 * No login. Returns only the sections the student turned on, read from their saved,
 * source-checked resume. A handle that does not exist, is switched off or is malformed
 * gets the same 404, and repeated misses from one address are slowed down so handles
 * can't be listed. Visitors are never identified: the address is hashed with a server
 * secret for rate limiting only, and a view is just a number added to today's count.
 */

const SITE = (Deno.env.get('SITE_URL') ?? (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map((value) => value.trim()).find((value) => value.startsWith('https://')) ?? '').replace(/\/$/, '')
const encoder = new TextEncoder()
const hmacKey = crypto.subtle.importKey('raw', encoder.encode(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])

const toHex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('')

async function visitor(request: Request) {
  const ip = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  return toHex(await crypto.subtle.sign('HMAC', await hmacKey, encoder.encode(ip))).slice(0, 24)
}

const baseHeaders: Record<string, string> = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'content-type, if-none-match',
  'access-control-expose-headers': 'etag, retry-after',
  'access-control-max-age': '600',
  'x-content-type-options': 'nosniff',
  'x-robots-tag': 'noindex',
}

const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { ...baseHeaders, ...headers } })

async function load(handle: string): Promise<{ profile: PublicProfile; userId: string } | null> {
  if (handleProblem(handle)) return null
  const { data: shared, error } = await admin.from('public_profiles').select('user_id, sections, updated_at').eq('handle', handle).eq('enabled', true).maybeSingle()
  if (error) throw error
  if (!shared) return null
  const { data: saved, error: savedError } = await admin.from('candidate_profiles')
    .select('display_name, direction, resume, resume_document_id, updated_at').eq('user_id', shared.user_id).not('completed_at', 'is', null).maybeSingle()
  if (savedError) throw savedError
  if (!saved?.display_name) return null
  let original: Resume | null = null
  if (saved.resume_document_id) {
    const { data: document } = await admin.from('resume_documents').select('resume').eq('id', saved.resume_document_id).eq('user_id', shared.user_id).eq('status', 'parsed').maybeSingle()
    original = (document?.resume as Resume | null) ?? null
  }
  const resume = saved.resume as Resume | null
  const profile = buildPublicProfile({
    handle, name: saved.display_name, direction: saved.direction, headline: resume?.basics.headline ?? null,
    updated_at: new Date(Math.max(Date.parse(shared.updated_at), Date.parse(saved.updated_at))).toISOString(),
    sections: shared.sections, resume, original,
  })
  return { profile, userId: shared.user_id }
}

async function lookup(handle: string, who: string) {
  await takeLimits([{ key: `public-profile:ip:${who}`, capacity: 60, refill: 1 }], 'Too many requests. Try again in a minute.')
  const found = await load(handle)
  if (!found) await takeLimits([{ key: `public-profile:miss:${who}`, capacity: 8, refill: 1 / 20 }], 'Too many lookups. Try again in a minute.')
  return found
}

const notFound = () => json({ error: { code: 'not_found', message: 'There is no public profile at this link.' } }, 404, { 'cache-control': 'public, max-age=10' })

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: baseHeaders })
  try {
    const who = await visitor(request)
    if (request.method === 'GET') {
      const handle = (new URL(request.url).searchParams.get('handle') ?? '').slice(0, 64)
      const found = await lookup(handle, who)
      if (!found) return notFound()
      const body = JSON.stringify({ profile: found.profile, json_ld: buildJsonLd(found.profile, SITE ? `${SITE}/p/${found.profile.handle}` : null) })
      const etag = `"${toHex(await crypto.subtle.digest('SHA-256', encoder.encode(body))).slice(0, 32)}"`
      const headers = { etag, 'cache-control': 'public, max-age=60, stale-while-revalidate=300', 'content-type': 'application/json; charset=utf-8' }
      if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: { ...baseHeaders, ...headers } })
      return new Response(body, { status: 200, headers: { ...baseHeaders, ...headers } })
    }
    if (request.method === 'POST') {
      const raw = await request.text()
      let handle = ''
      try { handle = String(JSON.parse(raw.slice(0, 500)).handle ?? '').slice(0, 64) } catch { /* not JSON: no handle */ }
      const found = await lookup(handle, who)
      if (!found) return notFound()
      // One counted view per visitor per handle every half hour, so a refresh or a bot loop adds nothing.
      let counted = true
      try { await takeLimits([{ key: `public-profile:view:${who}:${handle}`, capacity: 1, refill: 1 / 1800 }], '') } catch (failure) {
        if (!(failure instanceof HttpError)) throw failure
        counted = false
      }
      if (counted) await admin.rpc('profile_view_hit', { p_user_id: found.userId })
      return json({ counted }, 200, { 'cache-control': 'no-store' })
    }
    return json({ error: { code: 'method_not_allowed', message: 'Use GET or POST.' } }, 405, { allow: 'GET, POST, OPTIONS' })
  } catch (failure) {
    if (failure instanceof HttpError) {
      log('warn', 'public_profile_rejected', { code: failure.code, status: failure.status })
      return json({ error: { code: failure.code, message: failure.message } }, failure.status, { 'retry-after': String(Math.ceil((failure.retryAfterMs ?? 1000) / 1000)), 'cache-control': 'no-store' })
    }
    log('error', 'public_profile_failed', { error: (failure as Error).message })
    return json({ error: { code: 'internal', message: 'Something went wrong on our side. Try again.' } }, 500, { 'cache-control': 'no-store' })
  }
})
