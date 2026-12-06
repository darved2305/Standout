import type { Resume } from '@shared/resume/schema.ts'
import { supabase } from '@/lib/auth/client'
import { extractResume, ExtractError, sha256Hex, type ExtractedResume } from './extract'

export type ParseReport = {
  document_kind: 'resume' | 'not_resume' | 'unclear'
  warnings: { code: string; path: string; value?: string }[]
  unplaced: string[]
  recovered?: number
  stats: { fields: number; entries: number; removed: number; date_issues: number; source_lines: number; placed_lines: number }
}

export type ParsedDocument = {
  id: string
  status: 'parsed'
  method: 'model' | 'vision' | 'rules'
  model: string | null
  resume: Resume
  report: ParseReport
  timings: Record<string, number>
  file_name: string | null
  mime_type: string | null
  page_count: number | null
  source: 'upload' | 'paste'
}

export type Stage = 'reading' | 'uploading' | 'parsing' | 'waiting'

export class ParseError extends Error {
  readonly code: string
  readonly retryAfterMs?: number
  constructor(code: string, message: string, retryAfterMs?: number) {
    super(message)
    this.code = code
    this.retryAfterMs = retryAfterMs
  }
}

const extensions: Record<string, string> = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'text/plain': 'txt',
}

const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((resolve, reject) => {
  const timer = setTimeout(resolve, ms)
  signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')) }, { once: true })
})

async function accessToken() {
  if (!supabase) throw new ParseError('unavailable', 'Account services are unavailable. Try again later.')
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw new ParseError('unauthorized', 'Your session ended. Sign in again.')
  return { token: data.session.access_token, userId: data.session.user.id }
}

async function callParser(body: Record<string, unknown>, onStage: (stage: Stage, detail?: string) => void, signal?: AbortSignal): Promise<ParsedDocument> {
  const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/resume-parse`
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.VITE_SUPABASE_ANON_KEY
  const requestId = crypto.randomUUID()
  // Retries: a duplicate in progress, a busy model pool and network failures. Each wait has jitter.
  for (let attempt = 0; ; attempt++) {
    const { token } = await accessToken()
    let response: Response
    try {
      response = await fetch(url, {
        method: 'POST', signal,
        headers: { authorization: `Bearer ${token}`, apikey: key, 'content-type': 'application/json', 'x-request-id': requestId },
        body: JSON.stringify(body),
      })
    } catch (failure) {
      if ((failure as Error).name === 'AbortError') throw failure
      if (attempt >= 2) throw new ParseError('network', 'We couldn’t reach the server. Check your connection and try again.')
      await sleep(800 * 2 ** attempt + Math.random() * 600, signal)
      continue
    }
    const json = await response.json().catch(() => null) as { document?: ParsedDocument; error?: { code: string; message: string; retry_after_ms: number | null } } | null
    if (response.ok && json?.document) return json.document
    const error = json?.error ?? { code: 'internal', message: 'Something went wrong while reading your resume. Try again.', retry_after_ms: null }
    const wait = error.retry_after_ms ?? 3000
    if ((error.code === 'in_progress' && attempt < 20) || (error.code === 'busy' && attempt < 3 && wait <= 45000)) {
      onStage('waiting', error.code === 'busy' ? `Busy right now, retrying in ${Math.ceil(wait / 1000)}s` : undefined)
      await sleep(wait + Math.random() * 1000, signal)
      onStage('parsing')
      continue
    }
    if (response.status >= 500 && error.code === 'internal' && attempt < 1) {
      await sleep(1500 + Math.random() * 1000, signal)
      continue
    }
    throw new ParseError(error.code, error.message, error.retry_after_ms ?? undefined)
  }
}

/** Read the file locally, store the original privately, then parse it. */
export async function parseResumeFile(file: File, onStage: (stage: Stage, detail?: string) => void, signal?: AbortSignal): Promise<{ document: ParsedDocument; extracted: ExtractedResume }> {
  onStage('reading')
  const extracted = await extractResume(file)
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
  onStage('uploading', extracted.pageCount > 1 ? `${extracted.pageCount} pages` : undefined)
  const { userId } = await accessToken()
  const path = `${userId}/${extracted.sha256}.${extensions[extracted.mime]}`
  const { error } = await supabase!.storage.from('resumes').upload(path, new Blob([extracted.bytes], { type: extracted.mime }), { contentType: extracted.mime, upsert: false })
  // The same bytes may already be stored from an earlier attempt; the parser checks the hash either way.
  if (error && !/exists|duplicate/i.test(error.message)) throw new ParseError('upload_failed', 'We couldn’t upload your file. Check your connection and try again.')
  onStage('parsing')
  const document = await callParser({
    source: 'upload', sha256: extracted.sha256, file_name: extracted.fileName, mime_type: extracted.mime,
    byte_size: extracted.byteSize, page_count: extracted.pageCount, text: extracted.text, links: extracted.links, images: extracted.images,
  }, onStage, signal)
  return { document, extracted }
}

export async function parseResumeText(text: string, onStage: (stage: Stage, detail?: string) => void, signal?: AbortSignal): Promise<ParsedDocument> {
  const meaningful = (text.match(/[\p{L}\p{N}]/gu) ?? []).length
  if (meaningful < 20) throw new ParseError('no_text', 'Paste a little more of your resume first.')
  if (text.length > 60000) throw new ParseError('too_large', 'That’s too much text for one resume. Paste the main pages only.')
  onStage('parsing')
  const bytes = new TextEncoder().encode(text)
  return callParser({ source: 'paste', sha256: await sha256Hex(bytes), text, links: [], images: [] }, onStage, signal)
}

export async function downloadOriginal(path: string) {
  const { data, error } = await supabase!.storage.from('resumes').createSignedUrl(path, 60)
  if (error) throw error
  return data.signedUrl
}

export { ExtractError }
