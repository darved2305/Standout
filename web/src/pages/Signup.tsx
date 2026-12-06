import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AuthCaptcha } from '@/components/ui/AuthCaptcha'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Input'
import { GoogleAuthButton } from '@/components/ui/GoogleAuthButton'
import { useAuth } from '@/lib/auth/AuthProvider'
import { fieldErrors, signupSchema } from '@/lib/auth/validation'
import { safeRedirect } from '@/lib/auth/safeRedirect'
import { useCaptcha } from '@/lib/auth/useCaptcha'
import { AuthLayout, Divider, FormAlert } from './AuthLayout'

export default function Signup() {
  const { signUp, signInWithGoogle } = useAuth()
  const [params] = useSearchParams()
  const next = safeRedirect(params.get('next'))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [confirmationEmail, setConfirmationEmail] = useState('')
  const [pending, setPending] = useState<'email' | 'google'>()
  const captcha = useCaptcha()

  useEffect(() => { document.title = 'Create your account | Standout' }, [])

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || captcha.waiting) return
    setFormError('')
    const parsed = signupSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)))
    if (!parsed.success) return setErrors(fieldErrors(parsed.error))
    setErrors({})
    setPending('email')
    const result = await signUp(parsed.data.name, parsed.data.email, parsed.data.password, next, captcha.token)
    setPending(undefined)
    captcha.reset()
    if (!result.ok) return setFormError(result.message)
    setConfirmationEmail(parsed.data.email)
  }

  async function onGoogle() {
    setFormError('')
    setPending('google')
    const result = await signInWithGoogle(next)
    if (!result.ok) { setFormError(result.message); setPending(undefined) }
  }

  return (
    <AuthLayout footer={<>Already have an account? <Link to={`/login?next=${encodeURIComponent(next)}`} className="font-medium text-ink underline-offset-4 hover:underline">Sign in</Link></>}>
      {confirmationEmail ? (
        <>
          <h1 className="display text-[34px]">Check your inbox</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">
            If this address can be registered, a confirmation link is on its way to <strong className="break-all font-semibold text-ink">{confirmationEmail}</strong>.
          </p>
          <div className="mt-7 flex flex-wrap gap-4 text-sm font-medium">
            <Link className="underline underline-offset-4" to="/auth/resend" state={{ email: confirmationEmail }}>Resend email</Link>
            <button type="button" className="underline underline-offset-4" onClick={() => setConfirmationEmail('')}>Use a different address</button>
          </div>
        </>
      ) : (
        <>
          <h1 className="display text-[34px]">Create your account</h1>
          <p className="mt-2 text-[15px] text-ink-muted">Find startups that fit what you want to do.</p>
          <GoogleAuthButton onClick={onGoogle} disabled={Boolean(pending)} label={pending === 'google' ? 'Opening Google…' : 'Continue with Google'} />
          <Divider />
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            {formError && <FormAlert>{formError}</FormAlert>}
            <Field label="Your name" name="name" autoComplete="name" maxLength={80} error={errors.name} required />
            <Field label="Email" name="email" type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" error={errors.email} required />
            <Field label="Password" name="password" type="password" autoComplete="new-password" hint="Use at least 15 characters. A passphrase works well." error={errors.password} required />
            <AuthCaptcha key={captcha.attempt} onToken={captcha.setToken} />
            <Button type="submit" variant="secondary" size="lg" className="w-full" disabled={Boolean(pending) || captcha.waiting}>
              {pending === 'email' ? 'Creating account…' : 'Create account with email'}
            </Button>
          </form>
        </>
      )}
    </AuthLayout>
  )
}
