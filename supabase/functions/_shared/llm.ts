import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { log } from './log.ts'

/**
 * Calls open-weight models on Groq with structured output.
 *
 * Capacity: Groq limits each API key per model (tokens and requests per
 * minute). Several function instances can run at once, so the remaining
 * budget lives in Postgres (llm_key_budgets): each call reserves an estimate
 * first, and the provider's rate-limit headers then overwrite the estimate
 * with the real numbers. A 429 puts that key on cooldown for the time the
 * provider asks. Keys are tried in order of headroom, then the next model.
 *
 * Failures: every call has a timeout. Server errors and timeouts are retried
 * with exponential backoff and full jitter, a small fixed number of times.
 * Every attempt is written to llm_calls.
 */

const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions'

export type ModelSpec = { model: string; reasoning?: 'low' | 'medium'; vision?: boolean }

export class NoCapacityError extends Error {
  constructor(readonly waitMs: number) { super('No model capacity right now') }
}

/** Every model answered, but none produced usable output for this input. */
export class ModelOutputError extends Error {
  constructor() { super('No model produced usable output') }
}

type Key = { id: string; secret: string }
let keys: Key[] | undefined

async function sha256Hex(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function loadKeys(): Promise<Key[]> {
  if (keys) return keys
  const secrets = (Deno.env.get('GROQ_API_KEYS') ?? '').split(',').map((key) => key.trim()).filter(Boolean)
  keys = await Promise.all(secrets.map(async (secret) => ({ id: (await sha256Hex(secret)).slice(0, 12), secret })))
  return keys
}

/** Groq reports reset times like "697ms", "7.66s" or "1m26.4s". */
export function durationMs(value: string | null): number | null {
  if (!value) return null
  let total = 0
  let matched = false
  for (const [, amount, unit] of value.matchAll(/([\d.]+)(ms|h|m|s)/g)) {
    matched = true
    total += Number(amount) * (unit === 'ms' ? 1 : unit === 's' ? 1000 : unit === 'm' ? 60000 : 3600000)
  }
  return matched ? Math.ceil(total) : null
}

const intHeader = (headers: Headers, name: string) => {
  const value = headers.get(name)
  return value === null || value === '' || Number.isNaN(Number(value)) ? null : Math.floor(Number(value))
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const jitter = (attempt: number, base = 400, cap = 4000) => Math.random() * Math.min(cap, base * 2 ** attempt)

export type CallContext = { db: SupabaseClient; requestId: string; userId: string | null; documentId: string | null; purpose: string; deadline: number }
export type Message = { role: 'system' | 'user'; content: string | ({ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } })[] }

export type CallResult = { content: string; model: string; promptTokens: number | null; completionTokens: number | null }

/** Rough token count: about 3.6 characters per token for English resume text; images count as a fixed amount. */
export function estimateTokens(messages: Message[]): number {
  let chars = 0
  let images = 0
  for (const message of messages) {
    if (typeof message.content === 'string') chars += message.content.length
    else for (const part of message.content) part.type === 'text' ? chars += part.text.length : images++
  }
  return Math.ceil(chars / 3.6) + images * 1100 + 64
}

async function record(ctx: CallContext, row: Record<string, unknown>) {
  const { error } = await ctx.db.from('llm_calls').insert({ request_id: ctx.requestId, user_id: ctx.userId, document_id: ctx.documentId, purpose: ctx.purpose, provider: 'groq', ...row })
  if (error) log('warn', 'llm_call_log_failed', { request_id: ctx.requestId, error: error.message })
}

/**
 * Runs one request against the first model that has capacity and answers
 * correctly. Throws NoCapacityError when every key of every model is busy for
 * longer than the time left before `ctx.deadline`.
 */
export async function complete(ctx: CallContext, models: ModelSpec[], messages: Message[], options: {
  schema?: { name: string; schema: unknown }
  maxOutputTokens: number
  timeoutMs: number
  validate?: (content: string) => boolean
}): Promise<CallResult> {
  const available = await loadKeys()
  if (!available.length) throw new Error('GROQ_API_KEYS is not configured')
  const promptEstimate = estimateTokens(messages) + (options.schema ? Math.ceil(JSON.stringify(options.schema.schema).length / 3.6) : 0)
  let shortestWait = Infinity
  let lastFailure: 'capacity' | 'invalid' | 'transient' = 'capacity'

  for (const spec of models) {
    let transientFailures = 0
    // Several rounds per model: a round ends when no key can take the request right now.
    for (let round = 0; round < 6; round++) {
      const remaining = ctx.deadline - Date.now()
      if (remaining < 4000) break
      const maxTokens = options.maxOutputTokens
      const estimate = promptEstimate + Math.min(maxTokens, 3500)
      const { data: reservation, error: reserveError } = await ctx.db.rpc('llm_budget_reserve', {
        p_model: spec.model, p_key_ids: available.map((key) => key.id), p_estimate: estimate,
      }).single<{ key_id: string | null; wait_ms: number }>()
      if (reserveError) throw new Error(`Budget reservation failed: ${reserveError.message}`)
      if (!reservation.key_id) {
        shortestWait = Math.min(shortestWait, reservation.wait_ms)
        lastFailure = 'capacity'
        // Wait for the budget to refill only if that still leaves time to do the work.
        if (reservation.wait_ms + 15000 < remaining && reservation.wait_ms <= 20000) {
          await record(ctx, { model: spec.model, outcome: 'no_capacity', error: `waiting ${reservation.wait_ms}ms` })
          await sleep(reservation.wait_ms + jitter(0, 200, 800))
          continue
        }
        break
      }
      const key = available.find((candidate) => candidate.id === reservation.key_id)!
      const started = Date.now()
      const timeout = Math.min(options.timeoutMs, remaining - 2000)
      let response: Response
      try {
        response = await fetch(ENDPOINT, {
          method: 'POST',
          signal: AbortSignal.timeout(timeout),
          headers: { authorization: `Bearer ${key.secret}`, 'content-type': 'application/json' },
          body: JSON.stringify({
            model: spec.model,
            messages,
            temperature: 0,
            max_completion_tokens: maxTokens,
            ...(spec.reasoning ? { reasoning_effort: spec.reasoning } : {}),
            ...(options.schema ? { response_format: { type: 'json_schema', json_schema: { name: options.schema.name, strict: true, schema: options.schema.schema } } } : {}),
          }),
        })
      } catch (failure) {
        const timedOut = failure instanceof DOMException && (failure.name === 'TimeoutError' || failure.name === 'AbortError')
        await record(ctx, { model: spec.model, key_id: key.id, outcome: timedOut ? 'timeout' : 'network_error', latency_ms: Date.now() - started, error: String(failure).slice(0, 500) })
        log('warn', 'llm_call_failed', { request_id: ctx.requestId, model: spec.model, key_id: key.id, reason: timedOut ? 'timeout' : 'network' })
        lastFailure = 'transient'
        if (++transientFailures > 2) break
        await sleep(jitter(transientFailures))
        continue
      }

      const headers = response.headers
      const retryAfter = durationMs(headers.get('retry-after') ? `${headers.get('retry-after')}s` : null)
      await ctx.db.rpc('llm_budget_report', {
        p_key_id: key.id, p_model: spec.model,
        p_tokens_limit: intHeader(headers, 'x-ratelimit-limit-tokens'),
        p_tokens_remaining: intHeader(headers, 'x-ratelimit-remaining-tokens'),
        p_tokens_reset_ms: durationMs(headers.get('x-ratelimit-reset-tokens')),
        p_requests_remaining: intHeader(headers, 'x-ratelimit-remaining-requests'),
        p_requests_reset_ms: durationMs(headers.get('x-ratelimit-reset-requests')),
        p_cooldown_ms: response.status === 429 ? Math.max(retryAfter ?? 0, durationMs(headers.get('x-ratelimit-reset-tokens')) ?? 0, 1000) : null,
      })

      const latency = Date.now() - started
      const body = await response.text()
      let parsed: { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number }; error?: { message?: string; code?: string; failed_generation?: string } } = {}
      try { parsed = JSON.parse(body) } catch { /* reported below */ }
      const usage = { prompt_tokens: parsed.usage?.prompt_tokens ?? null, completion_tokens: parsed.usage?.completion_tokens ?? null }

      if (response.status === 429) {
        await record(ctx, { model: spec.model, key_id: key.id, outcome: 'rate_limited', http_status: 429, latency_ms: latency, error: parsed.error?.message?.slice(0, 500) })
        log('info', 'llm_rate_limited', { request_id: ctx.requestId, model: spec.model, key_id: key.id, retry_after_ms: retryAfter })
        lastFailure = 'capacity'
        continue
      }
      if (response.status >= 500) {
        await record(ctx, { model: spec.model, key_id: key.id, outcome: 'provider_error', http_status: response.status, latency_ms: latency, error: body.slice(0, 500) })
        lastFailure = 'transient'
        if (++transientFailures > 2) break
        await sleep(jitter(transientFailures))
        continue
      }
      // Strict mode sometimes rejects output that is valid JSON (for example a value it could not encode).
      // The raw generation comes back in the error; the caller's validation decides whether it is usable.
      const salvaged = response.status === 400 && typeof parsed.error?.failed_generation === 'string' && options.validate?.(parsed.error.failed_generation)
      if (salvaged) {
        await record(ctx, { model: spec.model, key_id: key.id, outcome: 'ok', http_status: 400, latency_ms: latency, error: 'used failed_generation after a strict-mode rejection' })
        return { content: parsed.error!.failed_generation!, model: spec.model, promptTokens: null, completionTokens: null }
      }
      const content = parsed.choices?.[0]?.message?.content ?? ''
      if (!response.ok || !content || (options.validate && !options.validate(content))) {
        // A 400 (for example output that failed the schema) won't succeed on retry with the same model.
        await record(ctx, { model: spec.model, key_id: key.id, outcome: 'invalid_output', http_status: response.status, latency_ms: latency, ...usage, error: (parsed.error?.message ?? 'empty or invalid output').slice(0, 500) })
        log('warn', 'llm_invalid_output', { request_id: ctx.requestId, model: spec.model, status: response.status, code: parsed.error?.code })
        lastFailure = 'invalid'
        break
      }
      await record(ctx, { model: spec.model, key_id: key.id, outcome: 'ok', http_status: response.status, latency_ms: latency, ...usage })
      return { content, model: spec.model, promptTokens: usage.prompt_tokens, completionTokens: usage.completion_tokens }
    }
  }
  if (lastFailure === 'invalid') throw new ModelOutputError()
  throw new NoCapacityError(Number.isFinite(shortestWait) ? shortestWait : 5000)
}
