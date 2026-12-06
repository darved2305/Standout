const origin = 'https://standout.invalid'

function unsafeCharacters(text: string) {
  return text.includes('\\') || [...text].some((character) => {
    const code = character.charCodeAt(0)
    return code < 32 || code === 127
  })
}

/** Only preserve destinations inside the protected app. */
export function safeRedirect(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || unsafeCharacters(next)) return '/app'
  try {
    const url = new URL(next, origin)
    if (url.origin !== origin || next.startsWith('//')) return '/app'
    const pathname = decodeURIComponent(url.pathname)
    if (unsafeCharacters(pathname)) return '/app'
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
