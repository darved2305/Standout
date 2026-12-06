import type { ReactNode } from 'react'
import { Navigate, useLocation, useSearchParams } from 'react-router'
import { useAuth } from './AuthProvider'
import { safeRedirect } from './safeRedirect'

export function SessionLoading() {
  return <div role="status" className="grid min-h-dvh place-items-center text-sm text-ink-muted">Loading Standout…</div>
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth()
  const location = useLocation()
  if (loading) return <SessionLoading />
  if (!session || session.user.is_anonymous || !session.user.email_confirmed_at) {
    const next = safeRedirect(location.pathname + location.search + location.hash)
    return <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />
  }
  return children
}

export function RedirectIfAuthed({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth()
  const [params] = useSearchParams()
  if (loading) return <SessionLoading />
  if (session?.user.email_confirmed_at && !session.user.is_anonymous) {
    return <Navigate to={safeRedirect(params.get('next'))} replace />
  }
  return children
}
