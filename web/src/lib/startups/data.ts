import { useCallback, useEffect, useState } from 'react'
import { supabase } from '@/lib/auth/client'
import type { Startup } from './match'

export * from './match'

const columns = `id, slug, name, website, logo_url, one_liner, description, industry, industries, tags, city, locations, team_size, year_founded,
  batch, stage, backers, open_jobs, source_url, linkedin_url, twitter_url, github_url, updated_at, details_synced_at,
  startup_jobs (id, title, role, employment_type, location, remote, salary, equity, min_experience, skills, url, posted_at, source),
  startup_founders (id, full_name, title, bio, avatar_url, linkedin_url, twitter_url)`

type State = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; startups: Startup[]; loadedAt: number }

/**
 * Every active startup with its open roles and current founders. Row-level
 * security hides closed ones. The list reloads, quietly, when the sync changes
 * a company, role or founder.
 */
export function useStartups(): [State, () => void] {
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)

  const load = useCallback(async (quiet: boolean) => {
    if (!supabase) return
    const { data, error } = await supabase.from('startups').select(columns).order('open_jobs', { ascending: false }).order('name').limit(1000)
    // A failed background refresh keeps what is already on screen.
    if (error || !data) { if (!quiet) setState({ kind: 'error' }); return }
    setState({ kind: 'ready', startups: data as unknown as Startup[], loadedAt: Date.now() })
  }, [])

  useEffect(() => {
    if (!supabase) return
    let active = true
    let timer: ReturnType<typeof setTimeout> | undefined
    void load(false)
    const refresh = () => { clearTimeout(timer); timer = setTimeout(() => { if (active) void load(true) }, 1500) }
    const channel = supabase.channel(`startups-live-${attempt}`)
    for (const table of ['startups', 'startup_jobs', 'startup_founders']) channel.on('postgres_changes', { event: '*', schema: 'public', table }, refresh)
    channel.subscribe()
    return () => { active = false; clearTimeout(timer); void supabase?.removeChannel(channel) }
  }, [attempt, load])

  return [state, () => { setState({ kind: 'loading' }); setAttempt((n) => n + 1) }]
}
