import { useCallback, useEffect, useState } from 'react'
import { publicSections, type PublicProfile, type PublicSection } from '@shared/profile/public.ts'
import type { Resume } from '@shared/resume/schema.ts'
import { supabase } from '@/lib/auth/client'

export type PublicSettings = { handle: string; enabled: boolean; sections: PublicSection[] }
export type SaveFailure = 'taken' | 'invalid' | 'unfinished' | 'failed'

const functionUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/public-profile`

export const profileUrl = (handle: string) => `${window.location.origin}/p/${handle}`
export const jsonUrl = (handle: string) => `${window.location.origin}/p/${handle}.json`

type SettingsState = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; settings: PublicSettings | null }

/** The signed-in student's own public profile settings. `settings` is null until they first publish. */
export function usePublicSettings() {
  const [state, setState] = useState<SettingsState>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!supabase) return
    let active = true
    void supabase.from('public_profiles').select('handle, enabled, sections').maybeSingle().then(({ data, error }) => {
      if (!active) return
      setState(error ? { kind: 'error' } : { kind: 'ready', settings: data ? { ...data, sections: data.sections.filter((s: string): s is PublicSection => (publicSections as readonly string[]).includes(s)) } : null })
    })
    return () => { active = false }
  }, [attempt])

  const reload = useCallback(() => { setState({ kind: 'loading' }); setAttempt((value) => value + 1) }, [])

  async function save(next: PublicSettings): Promise<SaveFailure | null> {
    const { data, error } = await supabase!.rpc('set_public_profile', { p_enabled: next.enabled, p_handle: next.handle, p_sections: next.sections }).single<PublicSettings>()
    if (error || !data) return error?.code === '23505' ? 'taken' : error?.code === '22023' ? (error.message.includes('Finish') ? 'unfinished' : 'invalid') : 'failed'
    setState({ kind: 'ready', settings: { handle: data.handle, enabled: data.enabled, sections: next.sections } })
    return null
  }

  return { state, reload, save }
}

/** True when the handle is valid and not held by someone else. Null if the check itself failed. */
export async function handleAvailable(handle: string): Promise<boolean | null> {
  const { data, error } = await supabase!.rpc('public_handle_available', { p_handle: handle })
  return error ? null : data === true
}

/** The saved resume file's parse result, which the public page compares edits against. */
export async function loadOriginalResume(documentId: string | null): Promise<Resume | null> {
  if (!documentId || !supabase) return null
  const { data } = await supabase.from('resume_documents').select('resume').eq('id', documentId).eq('status', 'parsed').maybeSingle()
  return (data?.resume as Resume | null) ?? null
}

export type ViewCounts = { total: number; week: number }

export function useViewCounts(enabled: boolean): ViewCounts | null | 'error' {
  const [counts, setCounts] = useState<ViewCounts | null | 'error'>(null)
  useEffect(() => {
    if (!supabase || !enabled) return
    let active = true
    void supabase.from('profile_views').select('day, views').order('day', { ascending: false }).limit(1000).then(({ data, error }) => {
      if (!active) return
      if (error || !data) return setCounts('error')
      const since = new Date(Date.now() - 6 * 86_400_000 + 5.5 * 3_600_000).toISOString().slice(0, 10)
      setCounts({ total: data.reduce((sum, row) => sum + row.views, 0), week: data.filter((row) => row.day >= since).reduce((sum, row) => sum + row.views, 0) })
    })
    return () => { active = false }
  }, [enabled])
  return counts
}

export type PublicResult =
  | { kind: 'ok'; profile: PublicProfile }
  | { kind: 'missing' | 'busy' | 'error' }

export async function fetchPublicProfile(handle: string, signal: AbortSignal): Promise<PublicResult> {
  try {
    const response = await fetch(`${functionUrl}?handle=${encodeURIComponent(handle)}`, { signal })
    if (response.status === 404) return { kind: 'missing' }
    if (response.status === 429) return { kind: 'busy' }
    if (!response.ok) return { kind: 'error' }
    const body = await response.json() as { profile: PublicProfile }
    return { kind: 'ok', profile: body.profile }
  } catch {
    return { kind: 'error' }
  }
}

/** Counts this visit. Text/plain keeps it a simple request with no preflight, and nothing about the visitor is sent. */
export function recordView(handle: string) {
  void fetch(functionUrl, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ handle }), keepalive: true }).catch(() => undefined)
}
