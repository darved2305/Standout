import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { supabase } from '@/lib/auth/client'
import { takeDestination } from '@/lib/auth/safeRedirect'
import { AuthLayout, FormAlert } from './AuthLayout'

async function finishGoogleSignIn(code: string) {
  if (!supabase) return false
  try {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)
    return !error && Boolean(data.session)
  } catch {
    return false
  }
}

export default function AuthCallback() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const code = params.get('error') ? null : params.get('code')
  const exchange = useRef<{ code: string; result: Promise<boolean> }>(undefined)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!code) return
    // React can re-run the effect in development; a PKCE code is single-use.
    if (exchange.current?.code !== code) {
      window.history.replaceState(window.history.state, '', '/auth/callback')
      exchange.current = { code, result: finishGoogleSignIn(code) }
    }
    let active = true
    void exchange.current.result.then((success) => {
      if (!active) return
      if (success) navigate(takeDestination(), { replace: true })
      else setFailed(true)
    })
    return () => { active = false }
  }, [code, navigate])

  const invalid = !code || failed
  return (
    <AuthLayout footer={invalid ? <Link to="/login" className="font-medium text-ink underline underline-offset-4">Back to sign in</Link> : null}>
      <h1 className="display text-[34px]">{invalid ? 'Try signing in again' : 'Signing you in'}</h1>
      {invalid
        ? <div className="mt-5"><FormAlert>Google sign-in didn’t finish. Start again in this browser.</FormAlert></div>
        : <p className="mt-2 text-[15px] text-ink-muted" role="status">Connecting your Google account…</p>}
    </AuthLayout>
  )
}
