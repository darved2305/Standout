import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/auth/client'
import { ApiError } from '@/lib/outreach/data'
import { contactStatus, type ContactState } from '../../../../supabase/functions/_shared/outreach/contact.ts'

export type { ContactState }

/** True when the write and send controls must not be offered for this founder. */
export const contactBlocked = (state: ContactState | undefined): boolean => !!state && contactStatus(state).kind !== 'open'

const CHUNK = 200

/** Whether each founder is opted out or at the contact limit, as counts only. Fetched once per founder. */
export function useContactStates(founderIds: string[]): Record<string, ContactState> {
  const [states, setStates] = useState<Record<string, ContactState>>({})
  const asked = useRef(new Set<string>())
  const key = founderIds.join(',')
  useEffect(() => {
    if (!supabase || !key) return
    const missing = key.split(',').filter((id) => !asked.current.has(id))
    for (let i = 0; i < missing.length; i += CHUNK) {
      const chunk = missing.slice(i, i + CHUNK)
      chunk.forEach((id) => asked.current.add(id))
      void supabase.rpc('contact_state', { p_founder_ids: chunk }).then(({ data }) => {
        if (!data) { chunk.forEach((id) => asked.current.delete(id)); return }
        setStates((previous) => ({ ...previous, ...Object.fromEntries((data as ContactState[]).map((row) => [row.founder_id, row])) }))
      })
    }
  }, [key])
  return states
}

export type ContactLimits = { max_students: number; window_days: number }

export function useContactLimits(): ContactLimits | null | undefined {
  const [limits, setLimits] = useState<ContactLimits | null | undefined>(supabase ? undefined : null)
  useEffect(() => {
    if (!supabase) return
    let active = true
    void supabase.from('contact_limits').select('max_students, window_days').single().then(({ data }) => { if (active) setLimits(data) })
    return () => { active = false }
  }, [])
  return limits
}

export type ContactSummary = { emails: number; domains: number; founders_suppressed: number; founders_at_limit: number; founders_contacted: number; max_students: number; window_days: number }

export async function loadContactSummary(): Promise<ContactSummary | null> {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('contact_summary').single<ContactSummary>()
  return error ? null : data
}

/** Public: needs no sign-in. The same answer comes back whether or not the address was known. */
export async function optOut(email: string, wholeDomain: boolean): Promise<{ whole_domain: boolean; shared_domain: boolean }> {
  const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL as string}/functions/v1/opt-out`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string },
    body: JSON.stringify({ email, whole_domain: wholeDomain }),
  }).catch(() => null)
  if (!response) throw new ApiError('network', 'Check your connection and try again.')
  const json = await response.json().catch(() => null)
  if (!response.ok) throw new ApiError(json?.error?.code ?? 'failed', json?.error?.message ?? 'Something went wrong. Try again.')
  return json
}
