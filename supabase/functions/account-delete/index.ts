import { createClient } from 'npm:@supabase/supabase-js@2'
import { log } from '../_shared/log.ts'

/**
 * POST /functions/v1/account-delete  { "confirm": "delete my account" }
 *
 * Deletes the signed-in user's files, then the user. Profiles, resume documents
 * and every other row keyed to the user are removed by foreign-key cascades.
 */

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})

function cors(origin: string | null): Record<string, string> {
  const allowed = (Deno.env.get('ALLOWED_ORIGINS') ?? 'http://localhost:5173').split(',').map((value) => value.trim())
  return {
    ...(origin && allowed.includes(origin) ? { 'access-control-allow-origin': origin } : {}),
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, x-request-id',
    'access-control-expose-headers': 'x-request-id',
    vary: 'Origin',
  }
}

Deno.serve(async (request) => {
  const headers: Record<string, string> = { ...cors(request.headers.get('origin')), 'cache-control': 'no-store' }
  if (request.method === 'OPTIONS') return new Response(null, { status: headers['access-control-allow-origin'] ? 204 : 403, headers })
  const requestId = crypto.randomUUID()
  const fail = (status: number, code: string, message: string) =>
    Response.json({ error: { code, message, request_id: requestId } }, { status, headers })

  if (request.method !== 'POST') return fail(405, 'method_not_allowed', 'Use POST.')
  if (request.headers.get('origin') && !headers['access-control-allow-origin']) return fail(403, 'forbidden_origin', 'This site is not allowed.')
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
  const { data } = token ? await admin.auth.getUser(token) : { data: { user: null } }
  const user = data.user
  if (!user) return fail(401, 'unauthorized', 'Sign in to continue.')

  let body: { confirm?: unknown } = {}
  try { body = await request.json() } catch { /* handled below */ }
  if (body.confirm !== 'delete my account') return fail(400, 'confirmation_required', 'Confirm that you want to delete your account.')

  const { data: limit } = await admin.rpc('rate_limit_take', { p_key: `account-delete:${user.id}`, p_capacity: 3, p_refill_per_second: 3 / 3600, p_cost: 1 })
    .single<{ allowed: boolean }>()
  if (limit && !limit.allowed) return fail(429, 'rate_limited', 'Too many attempts. Try again later.')

  try {
    // Remove stored files first: storage objects are not covered by database cascades.
    let removed = 0
    for (;;) {
      const { data: files, error } = await admin.storage.from('resumes').list(user.id, { limit: 100 })
      if (error) throw error
      if (!files?.length) break
      const { error: removeError } = await admin.storage.from('resumes').remove(files.map((file) => `${user.id}/${file.name}`))
      if (removeError) throw removeError
      removed += files.length
      if (files.length < 100) break
    }
    const { error } = await admin.auth.admin.deleteUser(user.id)
    if (error) throw error
    log('info', 'account_deleted', { request_id: requestId, user_id: user.id, files_removed: removed })
    return Response.json({ deleted: true }, { headers })
  } catch (failure) {
    log('error', 'account_delete_failed', { request_id: requestId, user_id: user.id, error: failure instanceof Error ? failure.message : String(failure) })
    return fail(500, 'internal', 'We couldn’t delete your account. Try again.')
  }
})
