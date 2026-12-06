import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2'

export class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly retryAfterMs?: number) { super(message) }
}

export const admin: SupabaseClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
})

export function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = (Deno.env.get('ALLOWED_ORIGINS') ?? 'http://localhost:5173').split(',').map((value) => value.trim())
  return {
    ...(origin && allowed.includes(origin) ? { 'access-control-allow-origin': origin } : {}),
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info, x-request-id',
    'access-control-expose-headers': 'x-request-id, retry-after',
    'access-control-max-age': '600',
    vary: 'Origin',
  }
}

/** The signed-in, email-confirmed, non-anonymous user behind the request's bearer token. */
export async function authenticate(request: Request): Promise<User> {
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) throw new HttpError(401, 'unauthorized', 'Sign in to continue.')
  const { data, error } = await admin.auth.getUser(token)
  const user = data?.user
  if (error || !user || user.is_anonymous || !user.email_confirmed_at || !user.email) throw new HttpError(401, 'unauthorized', 'Sign in to continue.')
  return user
}

type Limit = { key: string; capacity: number; refill: number }

/** Takes one token from every bucket, or none. Returns a function that gives them back. */
export async function takeLimits(limits: Limit[], message: string): Promise<() => Promise<void>> {
  const taken: Limit[] = []
  const refund = () => Promise.all(taken.map((limit) => admin.rpc('rate_limit_refund', { p_key: limit.key, p_capacity: limit.capacity, p_cost: 1 }))).then(() => undefined)
  for (const limit of limits) {
    const { data, error } = await admin.rpc('rate_limit_take', { p_key: limit.key, p_capacity: limit.capacity, p_refill_per_second: limit.refill, p_cost: 1 })
      .single<{ allowed: boolean; retry_after_ms: number }>()
    if (error) { await refund(); throw new Error(`Rate limit check failed: ${error.message}`) }
    if (!data.allowed) { await refund(); throw new HttpError(429, 'rate_limited', message, data.retry_after_ms) }
    taken.push(limit)
  }
  return refund
}

export async function readJson(request: Request, limit = 20_000): Promise<unknown> {
  if (request.method !== 'POST') throw new HttpError(405, 'method_not_allowed', 'Use POST.')
  const raw = await request.text()
  if (raw.length > limit) throw new HttpError(413, 'too_large', 'This request is too large.')
  try { return JSON.parse(raw) } catch { throw new HttpError(400, 'invalid_request', 'The request body is not valid JSON.') }
}

export function respond(handler: (request: Request, requestId: string) => Promise<Response>, name: string, log: (level: 'info' | 'warn' | 'error', event: string, fields?: Record<string, unknown>) => void) {
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('origin')
    const requestId = request.headers.get('x-request-id')?.slice(0, 64) || crypto.randomUUID()
    const headers: Record<string, string> = { ...corsHeaders(origin), 'x-request-id': requestId }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    const allowed = headers['access-control-allow-origin']
    if (origin && !allowed) return Response.json({ error: { code: 'forbidden_origin', message: 'This site isn’t allowed to call this function.' } }, { status: 403, headers })
    try {
      const response = await handler(request, requestId)
      for (const [key, value] of Object.entries(headers)) response.headers.set(key, value)
      return response
    } catch (failure) {
      if (failure instanceof HttpError) {
        log('warn', `${name}_rejected`, { request_id: requestId, code: failure.code, status: failure.status })
        return Response.json({ error: { code: failure.code, message: failure.message, ...(failure.retryAfterMs ? { retry_after_ms: failure.retryAfterMs } : {}) } }, {
          status: failure.status, headers: { ...headers, ...(failure.retryAfterMs ? { 'retry-after': String(Math.ceil(failure.retryAfterMs / 1000)) } : {}) },
        })
      }
      log('error', `${name}_failed`, { request_id: requestId, error: (failure as Error).message })
      return Response.json({ error: { code: 'internal', message: 'Something went wrong on our side. Try again.' } }, { status: 500, headers })
    }
  }
}
