import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'
import { AuthProvider } from '@/lib/auth/AuthProvider'
import { RedirectIfAuthed, RequireAuth } from '@/lib/auth/guards'
import Landing from '@/pages/Landing'

const Login = lazy(() => import('@/pages/Login'))
const Signup = lazy(() => import('@/pages/Signup'))
const AuthEmailRequest = lazy(() => import('@/pages/AuthEmailRequest'))
const AuthEmailAction = lazy(() => import('@/pages/AuthEmailAction'))
const AuthCallback = lazy(() => import('@/pages/AuthCallback'))
const AppHome = lazy(() => import('@/pages/AppHome'))
const AppPreview = lazy(() => import('@/pages/AppPreview'))
const NotFound = lazy(() => import('@/pages/NotFound'))
const Film = lazy(() => import('@/pages/Film'))

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<div role="status" className="grid min-h-dvh place-items-center text-sm text-ink-muted">Loading Standout…</div>}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<RedirectIfAuthed><Login /></RedirectIfAuthed>} />
            <Route path="/signup" element={<RedirectIfAuthed><Signup /></RedirectIfAuthed>} />
            <Route path="/forgot-password" element={<AuthEmailRequest key="reset-request" kind="recovery" />} />
            <Route path="/auth/resend" element={<AuthEmailRequest key="resend" kind="confirmation" />} />
            <Route path="/auth/confirm" element={<AuthEmailAction key="confirm" kind="confirmation" />} />
            <Route path="/auth/recovery" element={<AuthEmailAction key="recovery" kind="recovery" />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/app/*" element={<RequireAuth><AppHome /></RequireAuth>} />
            <Route path="/preview/app/:screen?" element={<AppPreview />} />
            <Route path="/film/:name" element={<Film />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  )
}
