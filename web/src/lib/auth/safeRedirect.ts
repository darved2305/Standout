const origin = 'https://standout.invalid'

/** Only preserve destinations inside the protected app. */
export function safeRedirect(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || /[\\\u0000-\u001f\u007f]/.test(next)) return '/app'
  try {
    const url = new URL(next, origin)
    if (url.origin !== origin || next.startsWith('//')) return '/app'
    const pathname = decodeURIComponent(url.pathname)
    if (pathname.includes('\\') || /[\u0000-\u001f\u007f]/.test(pathname)) return '/app'
    if (pathname === '/app' || pathname.startsWith('/app/')) return url.pathname + url.search + url.hash
  } catch {
    return '/app'
  }
  return '/app'
}

const destinationKey = 'standout.auth.destination'

export function rememberDestination(next: string) {
  try {
    sessionStorage.setItem(destinationKey, safeRedirect(next))
  } catch {
    // The account still opens at /app when browser storage is unavailable.
  }
}

export function takeDestination() {
  try {
    const next = sessionStorage.getItem(destinationKey)
    sessionStorage.removeItem(destinationKey)
    return safeRedirect(next)
  } catch {
    return '/app'
  }
}
