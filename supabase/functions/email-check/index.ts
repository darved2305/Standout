import { z } from 'npm:zod@4'
import { admin, authenticate, HttpError, readJson, respond, takeLimits } from '../_shared/http.ts'
import { complete, ModelOutputError, NoCapacityError, type Message, type ModelSpec } from '../_shared/llm.ts'
import { log } from '../_shared/log.ts'
import type { Fact } from '../_shared/outreach/compose.ts'
import { draftHash, lintEmail } from '../_shared/outreach/lint.ts'
import { READ_SYSTEM, readPrompt, readSchema, verifyRead, type ReadSource, type SavedCheck } from '../_shared/outreach/read.ts'

/**
 * POST /functions/v1/email-check   { outreach_id, subject, body }
 *
 * Scores the draft with the same rules the browser runs, then asks a model to
 * read it as the founder described by the synced company data. The model's read
 * is kept only if it passes verifyRead; otherwise the student gets the score
 * alone. The result is saved on the outreach row. Nothing edits the email.
 */

const Body = z.object({ outreach_id: z.uuid(), subject: z.string().max(200), body: z.string().max(4000) }).strict()
const models: ModelSpec[] = [{ model: 'openai/gpt-oss-120b', reasoning: 'low' }, { model: 'qwen/qwen3.8-27b' }, { model: 'openai/gpt-oss-20b', reasoning: 'low' }]
const DEADLINE_MS = 45_000

Deno.serve(respond(async (request, requestId) => {
  const started = Date.now()
  const user = await authenticate(request)
  const parsed = Body.safeParse(await readJson(request, 12_000))
  if (!parsed.success) throw new HttpError(400, 'invalid_request', `Invalid request: ${parsed.error.issues[0]?.path.join('.') || 'body'}`)
  const draft = { subject: parsed.data.subject.trim(), body: parsed.data.body.trim() }
  if (!draft.subject || draft.body.length < 20) throw new HttpError(422, 'draft_empty', 'Write a subject and a message first.')

  const { data: row } = await admin.from('outreach').select('id, startup_id, founder_id, facts').eq('id', parsed.data.outreach_id).eq('user_id', user.id).maybeSingle()
  if (!row) throw new HttpError(404, 'not_found', 'We couldn’t find that email.')
  const [{ data: founder }, { data: startup }, { data: roles }] = await Promise.all([
    admin.from('startup_founders').select('full_name, title, bio').eq('id', row.founder_id).single(),
    admin.from('startups').select('name, one_liner, industry, city, batch').eq('id', row.startup_id).single(),
    admin.from('startup_jobs').select('title, location, skills').eq('startup_id', row.startup_id).is('closed_at', null).limit(8),
  ])
  if (!founder || !startup) throw new HttpError(404, 'not_found', 'That founder isn’t available.')

  const refund = await takeLimits([
    { key: `email-check:burst:${user.id}`, capacity: 4, refill: 1 / 10 },
    { key: `email-check:day:${user.id}`, capacity: 40, refill: 40 / 86400 },
  ], 'You’re checking quickly. Try again in a moment.')

  const facts = row.facts as Fact[]
  const lint = lintEmail(draft, { facts, founder: founder.full_name, company: startup.name })
  const source: ReadSource = { draft, facts, founder, startup, roles: (roles ?? []).map((role) => ({ ...role, skills: role.skills ?? [] })) }

  let read: SavedCheck['read'] = null
  let problems: string[] = []
  try {
    const messages: Message[] = [{ role: 'system', content: READ_SYSTEM }, { role: 'user', content: readPrompt(source) }]
    const result = await complete({ db: admin, requestId, userId: user.id, documentId: null, purpose: 'email_check', deadline: started + DEADLINE_MS }, models, messages, {
      schema: { name: 'founder_read', schema: readSchema }, maxOutputTokens: 700, timeoutMs: 25_000,
      validate: (content) => {
        try { problems = verifyRead(JSON.parse(content), source).problems } catch { problems = ['not JSON'] }
        return problems.length === 0
      },
    })
    read = verifyRead(JSON.parse(result.content), source).read
  } catch (failure) {
    if (!(failure instanceof ModelOutputError || failure instanceof NoCapacityError)) log('warn', 'email_check_model_error', { request_id: requestId, error: (failure as Error).message })
    else log('info', 'email_check_no_read', { request_id: requestId, reason: failure instanceof NoCapacityError ? 'busy' : 'rejected', problems: problems.slice(0, 5) })
  }

  const check: SavedCheck = { at: new Date().toISOString(), hash: draftHash(draft), passed: lint.passed, total: lint.total, read }
  const { error } = await admin.from('outreach').update({ email_check: check }).eq('id', row.id).eq('user_id', user.id)
  if (error) { await refund(); throw new Error(`saving the check failed: ${error.message}`) }
  log('info', 'email_checked', { request_id: requestId, user_id: user.id, passed: lint.passed, read: read?.reply ?? null, ms: Date.now() - started })
  return Response.json({ check, status: read ? 'ok' : 'unavailable' })
}, 'email_check', log))
