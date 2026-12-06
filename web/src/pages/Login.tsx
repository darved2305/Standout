import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AuthCaptcha } from '@/components/ui/AuthCaptcha'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Input'
import { GoogleAuthButton } from '@/components/ui/GoogleAuthButton'
import { useAuth } from '@/lib/auth/AuthProvider'
import { fieldErrors, loginSchema } from '@/lib/auth/validation'
import { safeRedirect } from '@/lib/auth/safeRedirect'
import { clearFailures, lockedForMs, recordFailure } from '@/lib/auth/throttle'
import { useCaptcha } from '@/lib/auth/useCaptcha'
import { AuthLayout, Divider, FormAlert } from './AuthLayout'

export default function Login() {
  const { signIn, signInWithGoogle } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeRedirect(params.get('next'))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [pending, setPending] = useState<'email' | 'google'>()
  const [lockMs, setLockMs] = useState(lockedForMs)
  const captcha = useCaptcha()

  useEffect(() => { document.title = 'Sign in | Standout' }, [])
  const locked = lockMs > 0
  useEffect(() => {
    if (!locked) return
    const interval = setInterval(() => setLockMs(lockedForMs()), 1000)
    return () => clearInterval(interval)
  }, [locked])

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || lockedForMs() || captcha.waiting) return
    setFormError('')
    const parsed = loginSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)))
    if (!parsed.success) return setErrors(fieldErrors(parsed.error))
    setErrors({})
    setPending('email')
    const result = await signIn(parsed.data.email, parsed.data.password, captcha.token)
    if (result.ok) {
      clearFailures()
      navigate(next, { replace: true })
      return
    }
    if (result.invalidCredentials) recordFailure()
    setLockMs(lockedForMs())
    setFormError(result.message)
    setPending(undefined)
    captcha.reset()
  }

  async function onGoogle() {
    setFormError('')
    setPending('google')
    const result = await signInWithGoogle(next)
    if (!result.ok) { setFormError(result.message); setPending(undefined) }
  }

  return (
    <AuthLayout footer={<>New to Standout? <Link to={`/signup?next=${encodeURIComponent(next)}`} className="font-medium text-ink underline-offset-4 hover:underline">Create an account</Link></>}>
      <h1 className="display text-[34px]">Welcome back</h1>
      <p className="mt-2 text-[15px] text-ink-muted">Sign in to pick up where you left off.</p>
      <GoogleAuthButton onClick={onGoogle} disabled={Boolean(pending)} label={pending === 'google' ? 'Opening Google…' : 'Continue with Google'} />
      <Divider />
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {params.get('reset') === 'done' && <FormAlert tone="success">Password updated. Sign in with your new password.</FormAlert>}
        {formError && <FormAlert>{formError}</FormAlert>}
        {locked && <FormAlert tone="info">Try again in {Math.ceil(lockMs / 1000)} seconds.</FormAlert>}
        <Field label="Email" name="email" type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" error={errors.email} required />
        <Field label="Password" name="password" type="password" autoComplete="current-password" error={errors.password} required
          trailing={<Link to="/forgot-password" className="text-[13px] font-medium text-ink-muted hover:text-ink">Forgot password?</Link>} />
        <AuthCaptcha key={captcha.attempt} onToken={captcha.setToken} />
        <Button type="submit" variant="secondary" size="lg" className="w-full" disabled={Boolean(pending) || locked || captcha.waiting}>
          {pending === 'email' ? 'Signing in…' : 'Sign in with email'}
        </Button>
        <Link to="/auth/resend" className="block w-fit text-[13px] text-ink-muted underline-offset-4 hover:underline">Resend confirmation email</Link>
      </form>
    </AuthLayout>
  )
}
