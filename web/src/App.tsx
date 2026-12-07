import { lazy, Suspense } from 'react'
import { BrowserRouter, Outlet, Route, Routes } from 'react-router'
import { AuthProvider } from '@/lib/auth/AuthProvider'
import { RedirectIfAuthed, RequireAuth } from '@/lib/auth/guards'
import Landing from '@/pages/Landing'

const ProfileRoute = lazy(() => import('@/lib/profile/ProfileRoute').then((module) => ({ default: module.ProfileRoute })))
const OnboardingOnly = lazy(() => import('@/lib/profile/ProfileRoute').then((module) => ({ default: module.OnboardingOnly })))
const RequireCompletedProfile = lazy(() => import('@/lib/profile/ProfileRoute').then((module) => ({ default: module.RequireCompletedProfile })))
const Login = lazy(() => import('@/pages/Login'))
const Signup = lazy(() => import('@/pages/Signup'))
const AuthEmailRequest = lazy(() => import('@/pages/AuthEmailRequest'))
const AuthEmailAction = lazy(() => import('@/pages/AuthEmailAction'))
const AuthCallback = lazy(() => import('@/pages/AuthCallback'))
const Onboarding = lazy(() => import('@/pages/Onboarding'))
const WorkspaceLayout = lazy(() => import('@/pages/WorkspaceLayout'))
const AppHome = lazy(() => import('@/pages/AppHome'))
const Discover = lazy(() => import('@/pages/Discover'))
const Composer = lazy(() => import('@/pages/Composer'))
const People = lazy(() => import('@/pages/People'))
const DataMethod = lazy(() => import('@/pages/DataMethod'))
const Pipeline = lazy(() => import('@/pages/Pipeline'))
const StartupDetail = lazy(() => import('@/pages/StartupDetail'))
const AppPreview = lazy(() => import('@/pages/AppPreview'))
const Settings = lazy(() => import('@/pages/Settings'))
const NotFound = lazy(() => import('@/pages/NotFound'))
const Film = lazy(() => import('@/pages/Film'))
const OptOut = lazy(() => import('@/pages/OptOut'))
const PublicProfile = lazy(() => import('@/pages/PublicProfile'))
const CallPrep = lazy(() => import('@/pages/CallPrep'))

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<div role="status" className="grid min-h-dvh place-items-center text-sm text-ink-muted">Loading Standout…</div>}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<RedirectIfAuthed><Login /></RedirectIfAuthed>} />
            <Route path="/signup" element={<RedirectIfAuthed><Signup /></RedirectIfAuthed>} />
            <Route path="/opt-out" element={<OptOut />} />
            <Route path="/forgot-password" element={<AuthEmailRequest key="reset-request" kind="recovery" />} />
            <Route path="/auth/resend" element={<AuthEmailRequest key="resend" kind="confirmation" />} />
            <Route path="/auth/confirm" element={<AuthEmailAction key="confirm" kind="confirmation" />} />
            <Route path="/auth/recovery" element={<AuthEmailAction key="recovery" kind="recovery" />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/app" element={<RequireAuth><Outlet /></RequireAuth>}>
              <Route element={<ProfileRoute />}>
                <Route element={<OnboardingOnly />}>
                  <Route path="onboarding/:step?" element={<Onboarding />} />
                </Route>
                <Route element={<RequireCompletedProfile />}>
                  <Route path="profile/edit/:step?" element={<Onboarding key="profile-edit" editing />} />
                  <Route element={<WorkspaceLayout />}>
                    <Route index element={<Discover />} />
                    <Route path="startups/:slug" element={<StartupDetail />} />
                    <Route path="outreach/:id" element={<Composer />} />
                    <Route path="outreach/:id/call" element={<CallPrep />} />
                    <Route path="people" element={<People />} />
                    <Route path="pipeline" element={<Pipeline />} />
                    <Route path="data" element={<DataMethod />} />
                    <Route path="profile" element={<AppHome profilePage />} />
                    <Route path="settings" element={<Settings />} />
                    <Route path="*" element={<NotFound />} />
                  </Route>
                </Route>
              </Route>
            </Route>
            <Route path="/preview/app/:screen?" element={<AppPreview />} />
            <Route path="/film/:name" element={<Film />} />
            <Route path="/p/:handle" element={<PublicProfile />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  )
}
