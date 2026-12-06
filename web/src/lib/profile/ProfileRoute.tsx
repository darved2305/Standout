import { useCallback, useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/Button'
import { Logo } from '@/brand/Logo'
import { useAuth } from '@/lib/auth/AuthProvider'
import { supabase } from '@/lib/auth/client'
import { SessionLoading } from '@/lib/auth/guards'
import { CandidateProfileContext, completedDestination, ProfileConflict, useCandidateProfile } from './context'
import { profileSchema, type Profile } from './model'

type ProfileState = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; profile: Profile | null }
const profileFields = 'display_name, opportunities, interests, direction, education_stage, background, resume, resume_document_id, next_step, completed_at, revision'

function CandidateProfile({ userId }: { userId: string }) {
  const [state, setState] = useState<ProfileState>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const { signOut } = useAuth()

  const reload = useCallback(() => {
    setState({ kind: 'loading' })
    setAttempt((value) => value + 1)
  }, [])

  useEffect(() => {
    const client = supabase
    if (!client) return
    let active = true
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 12_000)
    async function load(database: NonNullable<typeof supabase>) {
      try {
        const { data, error } = await database.from('candidate_profiles').select(profileFields)
          .eq('user_id', userId).abortSignal(controller.signal).maybeSingle()
        if (error) throw error
        const profile = data ? profileSchema.parse(data) : null
        if (active) setState({ kind: 'ready', profile })
      } catch {
        if (active) setState({ kind: 'error' })
      } finally {
        clearTimeout(timeout)
      }
    }
    void load(client)
    return () => {
      active = false
      clearTimeout(timeout)
      controller.abort()
    }
  }, [attempt, userId])

  if (state.kind === 'loading') return <SessionLoading />
  if (state.kind === 'error') {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
        <Logo />
        <h1 className="display mt-5 text-3xl">We couldn’t load your profile</h1>
        <p className="text-sm text-ink-muted">Check your connection and try again.</p>
        <div className="flex gap-2">
          <Button onClick={reload}>Try again</Button>
          <Button variant="ghost" onClick={() => { void signOut() }}>Sign out</Button>
        </div>
      </main>
    )
  }

  const profile = state.profile
  async function save(step: number, values: Record<string, unknown>) {
    const { data, error } = await supabase!.rpc('save_candidate_profile_step', {
      p_step: step,
      p_expected_revision: profile?.revision ?? 0,
      p_values: values,
    }).single()
    if (error?.code === '40001' || error?.code === '22023') throw new ProfileConflict()
    if (error) throw error
    const saved = profileSchema.parse(data)
    setState({ kind: 'ready', profile: saved })
    return saved
  }

  return (
    <CandidateProfileContext.Provider value={{ profile, reload, save }}>
      <Outlet />
    </CandidateProfileContext.Provider>
  )
}

export function ProfileRoute() {
  const { session } = useAuth()
  if (!session) return null
  return <CandidateProfile key={session.user.id} userId={session.user.id} />
}

export function RequireCompletedProfile() {
  const { profile } = useCandidateProfile()
  const location = useLocation()
  if (!profile?.completed_at) {
    const next = completedDestination(location.pathname + location.search + location.hash)
    const to = next === '/app' ? '/app/onboarding' : `/app/onboarding?next=${encodeURIComponent(next)}`
    return <Navigate to={to} replace />
  }
  return <Outlet />
}

export function OnboardingOnly() {
  const { profile } = useCandidateProfile()
  const [params] = useSearchParams()
  if (profile?.completed_at) return <Navigate to={completedDestination(params.get('next'))} replace />
  return <Outlet />
}
