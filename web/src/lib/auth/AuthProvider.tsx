import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AuthError, Session } from '@supabase/supabase-js'
import { getRecoveryClient, supabase } from './client'
import { rememberDestination } from './safeRedirect'

type Result = { ok: true } | { ok: false; message: string; invalidCredentials?: boolean }
type AuthContextValue = {
  session: Session | null
  loading: boolean
  signIn: (email: string, password: string, captchaToken?: string) => Promise<Result>
  signUp: (name: string, email: string, password: string, next: string, captchaToken?: string) => Promise<Result>
  signInWithGoogle: (next: string) => Promise<Result>
  sendReset: (email: string, captchaToken?: string) => Promise<Result>
  resendConfirmation: (email: string, captchaToken?: string) => Promise<Result>
  signOut: () => Promise<Result>
}

const AuthContext = createContext<AuthContextValue | null>(null)
const notConnected = { ok: false, message: 'Account services are unavailable. Try again later.' } as const
const redirect = (path: string) => new URL(path, window.location.origin).href

function requestError(error: AuthError, fallback: string): Result {
  if (error.status === 429) return { ok: false, message: 'Too many attempts. Wait a minute and try again.' }
  if (error.code === 'captcha_failed') return { ok: false, message: 'Complete the security check and try again.' }
  if (error.status === 0 || !error.status || error.status >= 500) {
    return { ok: false, message: 'We couldn’t reach the account service. Try again in a moment.' }
  }
  return { ok: false, message: fallback }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(Boolean(supabase))

  useEffect(() => {
    if (!supabase) return
    // Supabase sends INITIAL_SESSION once its stored session has been resolved.
    const { data } = supabase.auth.onAuthStateChange((_event, current) => {
      setSession(current)
      setLoading(false)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const value = useMemo<AuthContextValue>(() => ({
    session,
    loading,
    async signIn(email, password, captchaToken) {
      if (!supabase) return notConnected
      const { error } = await supabase.auth.signInWithPassword({ email, password, options: { captchaToken } })
      if (!error) return { ok: true }
      if (error.code === 'invalid_credentials' || error.code === 'email_not_confirmed') {
        return {
          ok: false,
          invalidCredentials: error.code === 'invalid_credentials',
          message: 'We couldn’t sign you in. Check your details or look for the confirmation email.',
        }
      }
      return requestError(error, 'We couldn’t sign you in. Try again.')
    },
    async signUp(name, email, password, next, captchaToken) {
      if (!supabase) return notConnected
      rememberDestination(next)
      const { data, error } = await supabase.auth.signUp({
        email, password,
        options: { data: { full_name: name }, emailRedirectTo: redirect('/auth/confirm'), captchaToken },
      })
      if (error?.code === 'user_already_exists' || error?.code === 'email_exists') return { ok: true }
      if (error?.code === 'weak_password') return { ok: false, message: 'Choose a longer, less common passphrase.' }
      if (error) return requestError(error, 'We couldn’t create an account with those details.')
      if (data.session) {
        // Email signups are expected to confirm through the email template.
        await supabase.auth.signOut({ scope: 'local' })
        return { ok: false, message: 'Email confirmation is temporarily unavailable. Try Google sign-in.' }
      }
      return { ok: true }
    },
    async signInWithGoogle(next) {
      if (!supabase) return notConnected
      rememberDestination(next)
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: redirect('/auth/callback'), skipBrowserRedirect: true },
      })
      if (error || !data.url) return { ok: false, message: 'Google sign-in did not start. Try again.' }
      window.location.assign(data.url)
      return { ok: true }
    },
    async sendReset(email, captchaToken) {
      const client = getRecoveryClient()
      if (!client) return notConnected
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: redirect('/auth/recovery'),
        captchaToken,
      })
      if (!error || error.code === 'user_not_found') return { ok: true }
      return requestError(error, 'We couldn’t process the request. Try again.')
    },
    async resendConfirmation(email, captchaToken) {
      if (!supabase) return notConnected
      const { error } = await supabase.auth.resend({
        type: 'signup', email, options: { emailRedirectTo: redirect('/auth/confirm'), captchaToken },
      })
      if (!error || error.code === 'user_not_found' || error.code === 'user_already_exists' || error.code === 'email_not_confirmed') {
        return { ok: true }
      }
      return requestError(error, 'We couldn’t process the request. Try again.')
    },
    async signOut() {
      if (!supabase) return notConnected
      const { error } = await supabase.auth.signOut({ scope: 'local' })
      return error ? requestError(error, 'We couldn’t sign you out. Try again.') : { ok: true }
    },
  }), [session, loading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth requires AuthProvider')
  return ctx
}
