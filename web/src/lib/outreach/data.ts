import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/auth/client'

export type Stage = 'draft' | 'sent' | 'replied' | 'call' | 'won' | 'closed'
import type { EmailStatus } from '@/brand/colors'
import type { SavedCheck } from '@shared/outreach/read.ts'
export type { EmailStatus }

export type Outreach = {
  id: string; startup_id: string; founder_id: string; job_id: string | null; stage: Stage; subject: string; body: string
  facts: { id: string; side: string; text: string; source: string }[]; drafted_by: 'model' | 'template' | null
  to_email: string | null; to_status: EmailStatus | null; test_sent_at: string | null; test_send_count: number
  reply_text: string | null; reply_intent: string | null; reply_suggestion: string | null; next_action: string | null; next_action_due: string | null; created_at: string; updated_at: string
  email_check: SavedCheck | null
  startups: { slug: string; name: string; logo_url: string | null } | null
  startup_founders: { full_name: string; title: string | null } | null
}

const columns = '*, startups(slug, name, logo_url), startup_founders(full_name, title)'

export const stages: { id: Stage; label: string; hint: string }[] = [
  { id: 'draft', label: 'Drafts', hint: 'Not sent yet' },
  { id: 'sent', label: 'Sent', hint: 'Waiting for a reply' },
  { id: 'replied', label: 'Replied', hint: 'They wrote back' },
  { id: 'call', label: 'Call', hint: 'A conversation is set' },
  { id: 'won', label: 'Won', hint: 'An offer or a yes' },
  { id: 'closed', label: 'Closed', hint: 'No longer pursuing' },
]

/** The student's own outreach, kept fresh when anything changes. */
export function useOutreach(): { rows: Outreach[] | null; error: boolean; reload: () => void } {
  const [rows, setRows] = useState<Outreach[] | null>(null)
  const [error, setError] = useState(false)
  const load = useCallback(async () => {
    if (!supabase) return
    const { data, error: failure } = await supabase.from('outreach').select(columns).order('updated_at', { ascending: false }).limit(500)
    if (failure || !data) { setError(true); return }
    setError(false)
    setRows(data as unknown as Outreach[])
  }, [])
  useEffect(() => {
    if (!supabase) return
    let active = true
    void load()
    let timer: ReturnType<typeof setTimeout> | undefined
    const channel = supabase.channel('outreach-live').on('postgres_changes', { event: '*', schema: 'public', table: 'outreach' }, () => {
      clearTimeout(timer); timer = setTimeout(() => { if (active) void load() }, 400)
    }).subscribe()
    return () => { active = false; clearTimeout(timer); void supabase?.removeChannel(channel) }
  }, [load])
  return { rows, error, reload: () => { setError(false); void load() } }
}

export class ApiError extends Error {
  code: string
  constructor(code: string, message: string) { super(message); this.code = code }
}

export async function callFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new ApiError('offline', 'The app isn’t connected.')
  const { data: session } = await supabase.auth.getSession()
  const base = import.meta.env.VITE_SUPABASE_URL as string
  const response = await fetch(`${base}/functions/v1/${name}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${session.session?.access_token ?? ''}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string },
    body: JSON.stringify(body),
  }).catch(() => null)
  if (!response) throw new ApiError('network', 'Check your connection and try again.')
  const json = await response.json().catch(() => null)
  if (!response.ok) throw new ApiError(json?.error?.code ?? 'failed', json?.error?.message ?? 'Something went wrong. Try again.')
  return json as T
}

export const draftEmail = (body: { founder_id: string; job_id?: string | null; tone?: 'warm' | 'crisp' | 'neutral'; regenerate?: boolean }) =>
  callFunction<{ outreach: Outreach; reused: boolean }>('draft-email', body)
export const sendTest = (outreach_id: string, confirm_risky = false) => callFunction<{ outreach: Outreach; sent_to: string }>('send-test', { outreach_id, confirm_risky })

export const analyseReply = (outreach_id: string, reply_text: string) =>
  callFunction<{ outreach: Outreach; intent: string; label: string; analysed_by: 'model' | 'rules' }>('reply-assist', { outreach_id, reply_text })

export async function updateOutreach(id: string, patch: Partial<Pick<Outreach, 'subject' | 'body' | 'stage' | 'reply_text' | 'next_action' | 'next_action_due'>>) {
  const { error } = await supabase!.from('outreach').update(patch).eq('id', id)
  if (error) throw new ApiError(error.code, error.message)
}
export async function deleteOutreach(id: string) {
  const { error } = await supabase!.from('outreach').delete().eq('id', id)
  if (error) throw new ApiError(error.code, error.message)
}

/** The best address we hold for each founder, by founder id. Students can read only the best one. */
export async function loadFounderEmails(founderIds: string[]): Promise<Record<string, { email: string; status: EmailStatus; method: string; evidence_url: string | null }>> {
  if (!supabase || founderIds.length === 0) return {}
  const { data } = await supabase.from('founder_emails').select('founder_id, email, status, method, evidence_url').in('founder_id', founderIds)
  return Object.fromEntries((data ?? []).map((row) => [row.founder_id, row]))
}

export const statusCopy: Record<EmailStatus, { label: string; note: string }> = {
  verified: { label: 'Verified', note: 'The company published it, or its mail server confirmed it exists.' },
  likely: { label: 'Likely', note: 'Matches the address pattern this company uses.' },
  risky: { label: 'Risky', note: 'This domain accepts any address, so we can’t tell if it reaches them.' },
  unknown: { label: 'Unconfirmed', note: 'The mail server wouldn’t confirm it, so we won’t send to it.' },
  invalid: { label: 'Not working', note: 'This address bounces.' },
}
