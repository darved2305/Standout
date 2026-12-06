import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { AuthCaptcha } from '@/components/ui/AuthCaptcha'
import { Button } from '@/components/ui/Button'
import { Field } from '@/components/ui/Input'
import { useAuth } from '@/lib/auth/AuthProvider'
import { emailSchema } from '@/lib/auth/validation'
import { useCaptcha } from '@/lib/auth/useCaptcha'
import { AuthLayout, FormAlert } from './AuthLayout'

export default function AuthEmailRequest({ kind }: { kind: 'recovery' | 'confirmation' }) {
  const { sendReset, resendConfirmation } = useAuth()
  const { state } = useLocation()
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [pending, setPending] = useState(false)
  const captcha = useCaptcha()
  const recovery = kind === 'recovery'
  const label = recovery ? 'Reset your password' : 'Resend confirmation email'
  useEffect(() => { document.title = `${label} | Standout` }, [label])

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || captcha.waiting) return
    const parsed = emailSchema.safeParse(new FormData(event.currentTarget).get('email'))
    if (!parsed.success) return setError(parsed.error.issues[0].message)
    setError('')
    setPending(true)
    const request = recovery ? sendReset : resendConfirmation
    const result = await request(parsed.data, captcha.token)
    setPending(false)
    captcha.reset()
    if (result.ok) setSent(true)
    else setError(result.message)
  }

  return (
    <AuthLayout footer={<Link to="/login" className="font-medium text-ink hover:underline">Back to sign in</Link>}>
      <h1 className="display text-[34px]">{sent ? 'Check your inbox' : label}</h1>
      {sent ? (
        <p className="mt-3 text-[15px] leading-relaxed text-ink-muted">
          {recovery ? 'If an account uses that address, we’ll send a password reset link.' : 'If that address still needs confirmation, we’ll send a new link.'}
        </p>
      ) : (
        <form onSubmit={onSubmit} noValidate className="mt-8 space-y-4">
          {error && <FormAlert>{error}</FormAlert>}
          <Field label="Email" name="email" type="email" autoComplete="email" defaultValue={typeof state?.email === 'string' ? state.email : undefined} required />
          <AuthCaptcha key={captcha.attempt} onToken={captcha.setToken} />
          <Button type="submit" size="lg" className="w-full" disabled={pending || captcha.waiting}>
            {pending ? 'Sending…' : recovery ? 'Send reset link' : 'Send confirmation link'}
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
