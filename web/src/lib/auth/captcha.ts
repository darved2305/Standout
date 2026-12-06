type Turnstile = {
  render: (element: HTMLElement, options: {
    sitekey: string
    size: 'flexible' | 'compact'
    theme: 'light'
    callback: (token: string) => void
    'expired-callback': () => void
    'error-callback': () => void
  }) => string
  remove: (widgetId: string) => void
}

export const captchaSiteKey: string | undefined = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim()

let loading: Promise<Turnstile> | undefined

export function loadTurnstile() {
  const current = () => (window as Window & { turnstile?: Turnstile }).turnstile
  const loaded = current()
  if (loaded) return Promise.resolve(loaded)
  if (loading) return loading

  loading = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const fail = () => {
      clearTimeout(timeout)
      script.remove()
      loading = undefined
      reject(new Error('Could not load Turnstile'))
    }
    const timeout = window.setTimeout(fail, 10_000)
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.addEventListener('load', () => {
      const api = current()
      if (!api) return fail()
      clearTimeout(timeout)
      resolve(api)
    }, { once: true })
    script.addEventListener('error', fail, { once: true })
    document.head.append(script)
  })
  return loading
}
