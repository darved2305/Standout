import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Field } from '@/components/ui/Input'
import { useAuth } from '@/lib/auth/AuthProvider'
import { getRecoveryClient, supabase } from '@/lib/auth/client'
import { takeDestination } from '@/lib/auth/safeRedirect'
import { fieldErrors, recoverySchema } from '@/lib/auth/validation'
import { AuthLayout, FormAlert } from './AuthLayout'

export default function AuthEmailAction({ kind }: { kind: 'recovery' | 'confirmation' }) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { session, signOut } = useAuth()
  const [credential] = useState(() => {
    const token = params.get('token_hash')
    const code = params.get('code')
    if (token && /^[A-Za-z0-9_-]{24,256}$/.test(token)) return { kind: 'token' as const, value: token }
    if (code && /^[A-Za-z0-9_-]{8,256}$/.test(code)) return { kind: 'code' as const, value: code }
    return null
  })
  const [status, setStatus] = useState<'start' | 'invalid' | 'password' | 'done'>(() =>
    credential ? 'start' : 'invalid',
  )
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [revocationFailed, setRevocationFailed] = useState(false)
  const recoveryUser = useRef<string>(undefined)
  const recoveryClient = useRef<ReturnType<typeof getRecoveryClient>>(null)
  const recovery = kind === 'recovery'
  const title = status === 'invalid' ? 'This link is no longer valid'
    : status === 'done' ? 'Password updated'
      : status === 'password' ? 'Choose a new password'
        : recovery ? 'Reset your password' : 'Confirm your email'

  useEffect(() => {
    // Remove the credential from the address bar and browser history before it
    // can be carried into a later navigation. Verification still needs a click.
    window.history.replaceState(window.history.state, '', window.location.pathname)
  }, [])
  useEffect(() => { document.title = `${title} | Standout` }, [title])

  async function verify() {
    if (pending || !credential) return
    setError('')
    if (recovery) recoveryClient.current ??= getRecoveryClient()
    const client = recovery ? recoveryClient.current : supabase
    if (!client) return setError('Account services are unavailable. Try again later.')
    setPending(true)
    const { data, error: failure } = credential.kind === 'code'
      ? await client.auth.exchangeCodeForSession(credential.value)
      : await client.auth.verifyOtp({ token_hash: credential.value, type: recovery ? 'recovery' : 'email' })
    setPending(false)
    if (failure) {
      if (failure.code === 'pkce_code_verifier_not_found') {
        return setError('Open this link in the browser where you requested it, or request a fresh link.')
      }
      if (failure.status === 429) return setError('Too many attempts. Wait a minute and try again.')
      if (!failure.status || failure.status >= 500) return setError('We couldn’t connect. Try again.')
      return setStatus('invalid')
    }
    if (!data.session) return setStatus('invalid')
    if (recovery) {
      recoveryUser.current = data.session.user.id
      setStatus('password')
    } else navigate(takeDestination(), { replace: true })
  }

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const client = recoveryClient.current
    if (pending || !client) return
    setError('')
    const parsed = recoverySchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)))
    if (!parsed.success) return setErrors(fieldErrors(parsed.error))
    setErrors({})
    setPending(true)
    const { error: failure } = await client.auth.updateUser({ password: parsed.data.password })
    if (failure) {
      setPending(false)
      if (failure.code === 'session_not_found' || failure.status === 401) return setStatus('invalid')
      if (failure.code === 'same_password' || failure.code === 'weak_password') {
        return setErrors({ password: failure.code === 'same_password' ? 'Choose a password you haven’t used for this account.' : 'Choose a less common passphrase.' })
      }
      return setError('We couldn’t update your password. Try again.')
    }
    const revoked = await client.auth.signOut({ scope: 'global' })
    recoveryClient.current = null
    if (session?.user.id === recoveryUser.current) await signOut()
    setRevocationFailed(Boolean(revoked.error))
    setPending(false)
    setStatus('done')
  }

  return (
    <AuthLayout footer={<Link to="/login" className="font-medium text-ink underline-offset-4 hover:underline">Back to sign in</Link>}>
      <h1 className="display text-[34px]">{title}</h1>
      {status === 'invalid' && (
        <>
          <p className="mt-3 text-[15px] text-ink-muted">Request a fresh link to continue.</p>
          <ButtonLink to={recovery ? '/forgot-password' : '/auth/resend'} size="lg" className="mt-7 w-full">Request a new link</ButtonLink>
        </>
      )}
      {status === 'start' && (
        <div className="mt-5 space-y-5">
          <p className="text-[15px] text-ink-muted">{recovery ? 'Continue to choose and save a new password.' : 'Verify this address to continue setting up Standout.'}</p>
          {error && <FormAlert>{error}</FormAlert>}
          <Button size="lg" className="w-full" disabled={pending} onClick={verify}>{pending ? 'Checking link…' : recovery ? 'Continue' : 'Confirm email'}</Button>
        </div>
      )}
      {status === 'password' && (
        <form onSubmit={updatePassword} noValidate className="mt-7 space-y-4">
          {error && <FormAlert>{error}</FormAlert>}
          <Field label="New password" name="password" type="password" autoComplete="new-password" hint="Use at least 15 characters." error={errors.password} required />
          <Field label="Confirm password" name="confirmation" type="password" autoComplete="new-password" error={errors.confirmation} required />
          <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending ? 'Updating…' : 'Update password'}</Button>
        </form>
      )}
      {status === 'done' && (
        <div className="mt-5 space-y-5">
          {revocationFailed && <FormAlert tone="info">Your password changed. We couldn’t confirm that other sessions were signed out.</FormAlert>}
          <ButtonLink to="/login?reset=done" size="lg" className="w-full">Continue to sign in</ButtonLink>
        </div>
      )}
    </AuthLayout>
  )
}
