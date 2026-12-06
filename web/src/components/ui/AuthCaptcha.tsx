import { useEffect, useRef, useState } from 'react'
import { captchaSiteKey, loadTurnstile } from '@/lib/auth/captcha'

export function AuthCaptcha({ onToken }: { onToken: (token: string | undefined) => void }) {
  const holder = useRef<HTMLDivElement>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!captchaSiteKey || !holder.current) return
    const element = holder.current
    const sitekey = captchaSiteKey
    let cancelled = false
    let remove: (() => void) | undefined
    loadTurnstile().then((turnstile) => {
      if (cancelled) return
      const id = turnstile.render(element, {
        sitekey,
        size: window.matchMedia('(max-width: 370px)').matches ? 'compact' : 'flexible',
        theme: 'light',
        callback: (token) => { setError(false); onToken(token) },
        'expired-callback': () => onToken(undefined),
        'error-callback': () => { setError(true); onToken(undefined) },
      })
      remove = () => turnstile.remove(id)
    }).catch(() => { if (!cancelled) setError(true) })
    return () => { cancelled = true; remove?.() }
  }, [attempt, onToken])

  if (!captchaSiteKey) return null
  return (
    <div>
      <div ref={holder} className="min-h-16" />
      {error && (
        <button type="button" className="text-sm font-medium underline underline-offset-4" onClick={() => {
          onToken(undefined)
          setError(false)
          setAttempt((value) => value + 1)
        }}>
          Retry security check
        </button>
      )}
    </div>
  )
}
