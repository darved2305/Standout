import { createContext, useContext } from 'react'
import { safeRedirect } from '@/lib/auth/safeRedirect'
import type { Profile } from './model'

type ProfileState = {
  profile: Profile | null
  reload: () => void
  save: (step: number, values: Record<string, unknown>) => Promise<Profile>
}

export const CandidateProfileContext = createContext<ProfileState | null>(null)

export class ProfileConflict extends Error {}

export function useCandidateProfile() {
  const context = useContext(CandidateProfileContext)
  if (!context) throw new Error('useCandidateProfile requires ProfileRoute')
  return context
}

export function completedDestination(next: string | null) {
  const destination = safeRedirect(next)
  return /^\/app\/onboarding(?:[/#?]|$)/i.test(destination) ? '/app' : destination
}
