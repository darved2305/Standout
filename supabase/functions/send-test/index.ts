import { z } from 'npm:zod@4'
import { admin, authenticate, HttpError, readJson, respond, takeLimits } from '../_shared/http.ts'
import { log } from '../_shared/log.ts'
import { contactRefusal, requireContactAllowed } from '../_shared/outreach/gate.ts'
import { assertSelfOnly, buildTestMessage, sendDecision } from '../_shared/outreach/send.ts'

/**
 * POST /functions/v1/send-test   { outreach_id, confirm_risky? }
 *
 * Sends the student's draft to THEIR OWN inbox, never to the founder. The
 * recipient is taken from the verified token here, not from the request, and
 * is checked again just before the call. The founder appears only in the
 * subject and the first lines of the text. On success the draft moves to
 * "sent" in the pipeline.
 *
 * Secrets: RESEND_API_KEY (required), RESEND_FROM (optional sender).
 */

const Body = z.object({ outreach_id: z.uuid(), confirm_risky: z.boolean().default(false) }).strict()

Deno.serve(respond(async (request, requestId) => {
  const started = Date.now()
  const user = await authenticate(request)
  const parsed = Body.safeParse(await readJson(request))
  if (!parsed.success) throw new HttpError(400, 'invalid_request', `Invalid request: ${parsed.error.issues[0]?.path.join('.') || 'body'}`)
  const { outreach_id, confirm_risky } = parsed.data

  const { data: row } = await admin.from('outreach')
    .select('id, stage, subject, body, founder_id, startup_id, test_send_count, startup_founders!inner(full_name), startups!inner(name)').eq('id', outreach_id).eq('user_id', user.id).maybeSingle()
  if (!row) throw new HttpError(404, 'not_found', 'We couldn’t find that draft.')
  if (!['draft', 'sent'].includes(row.stage)) throw new HttpError(409, 'wrong_stage', 'This one has already moved on.')
  if (!row.subject.trim() || row.body.trim().length < 20) throw new HttpError(422, 'draft_empty', 'Write a subject and a message first.')

  await requireContactAllowed(user.id, row.founder_id, (row as unknown as { startups: { name: string } }).startups.name)

  const { data: best } = await admin.from('founder_emails').select('email, status').eq('founder_id', row.founder_id).eq('is_best', true).maybeSingle()
  const decision = sendDecision(best?.status ?? null, confirm_risky)
  if (!decision.ok) throw new HttpError(decision.code === 'confirm_risky' ? 409 : 422, decision.code, decision.message)

  const key = Deno.env.get('RESEND_API_KEY')
  if (!key) throw new HttpError(503, 'send_not_configured', 'Sending isn’t set up on this server yet.')

  const refund = await takeLimits([
    { key: `send-test:burst:${user.id}`, capacity: 3, refill: 1 / 20 },
    { key: `send-test:day:${user.id}`, capacity: 15, refill: 15 / 86400 },
  ], 'You’ve sent a lot of tests. Try again later.')

  const origin = request.headers.get('origin')
  const founderName = (row as unknown as { startup_founders: { full_name: string } }).startup_founders.full_name
  const message = buildTestMessage({ userEmail: user.email!, founderName, founderEmail: best!.email, status: best!.status, subject: row.subject, body: row.body, optOutUrl: origin ? `${origin}/opt-out` : undefined })
  assertSelfOnly(message, user.email!)

  let provider: Response
  try {
    provider = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'idempotency-key': `${row.id}:${row.test_send_count}` },
      body: JSON.stringify({ from: Deno.env.get('RESEND_FROM') ?? 'Standout <onboarding@resend.dev>', to: message.to, subject: message.subject, text: message.text }),
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    await refund()
    throw new HttpError(502, 'provider_unreachable', 'The email service didn’t answer. Try again.')
  }
  const result = await provider.json().catch(() => ({})) as { id?: string; message?: string }
  if (!provider.ok || !result.id) {
    await refund()
    log('warn', 'test_send_rejected', { request_id: requestId, status: provider.status })
    throw new HttpError(502, 'provider_rejected', provider.status === 403 || provider.status === 422
      ? 'The email service refused this address. In test mode it can only send to the account owner.'
      : 'The email service could not send this. Try again.')
  }

  const { data: saved, error } = await admin.from('outreach').update({
    stage: 'sent', to_email: best!.email, to_status: best!.status, test_sent_at: new Date().toISOString(),
    test_send_count: row.test_send_count + 1, provider_message_id: result.id,
  }).eq('id', row.id).select('*').single()
  if (error) throw contactRefusal(error) ?? new Error(`recording the send failed: ${error.message}`)
  log('info', 'test_sent', { request_id: requestId, user_id: user.id, outreach_id: row.id, status: best!.status, ms: Date.now() - started })
  return Response.json({ outreach: saved, sent_to: user.email })
}, 'send_test', log))
