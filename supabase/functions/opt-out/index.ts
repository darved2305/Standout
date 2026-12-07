import { z } from 'npm:zod@4'
import { admin, HttpError, readJson, respond, takeLimits } from '../_shared/http.ts'
import { log } from '../_shared/log.ts'
import { domainOf, isSharedDomain, normaliseEmail, suppressionsFor } from '../_shared/outreach/contact.ts'

/**
 * POST /functions/v1/opt-out   { email, whole_domain? }      (public, no sign-in)
 *
 * Puts an address, and optionally its whole company domain, on the list that
 * every student's write and send is checked against. Adding is the safe
 * direction, so it takes effect at once and needs no confirmation. The answer is
 * the same whether or not we held the address, so nobody can use this to find
 * out who is in our data. Requests are limited per caller; the caller's
 * address is only ever kept as a keyed hash.
 */

const Body = z.object({ email: z.string().max(320), whole_domain: z.boolean().default(false) }).strict()

async function callerKey(request: Request): Promise<string> {
  const ip = request.headers.get('cf-connecting-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown'
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(ip)))
  return Array.from(mac.slice(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

Deno.serve(respond(async (request, requestId) => {
  const parsed = Body.safeParse(await readJson(request, 2_000))
  if (!parsed.success) throw new HttpError(400, 'invalid_request', 'Enter one email address.')
  const address = normaliseEmail(parsed.data.email)
  if (!address) throw new HttpError(400, 'invalid_email', 'That doesn’t look like an email address. Enter one address, like name@company.com.')
  await takeLimits([{ key: `opt-out:caller:${await callerKey(request)}`, capacity: 6, refill: 6 / 3600 }], 'Too many requests from this connection. Try again in a few minutes.')

  const rows = suppressionsFor(address, parsed.data.whole_domain)
  const { error } = await admin.from('contact_suppressions').upsert(rows, { onConflict: 'kind,value', ignoreDuplicates: true })
  if (error) throw new Error(`saving the opt-out failed: ${error.message}`)
  log('info', 'opted_out', { request_id: requestId, domain: rows.length > 1 })
  return Response.json({ ok: true, whole_domain: rows.length > 1, shared_domain: parsed.data.whole_domain && isSharedDomain(domainOf(address)) })
}, 'opt_out', log))
