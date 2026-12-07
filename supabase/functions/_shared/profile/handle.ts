/** Handles for public profile links. Mirrored by public_handle_ok() in the database. */

export const reservedHandles = [
  'about', 'admin', 'administrator', 'api', 'app', 'assets', 'auth', 'blog', 'contact', 'dashboard', 'data', 'discover',
  'email', 'film', 'forgot-password', 'founders', 'help', 'home', 'jobs', 'login', 'logout', 'mail', 'me', 'null',
  'official', 'onboarding', 'p', 'people', 'pipeline', 'preview', 'pricing', 'privacy', 'profile', 'public', 'root',
  'security', 'settings', 'signup', 'standout', 'startups', 'static', 'status', 'support', 'team', 'terms', 'undefined',
  'user', 'users', 'www',
]

export const HANDLE_MIN = 3
export const HANDLE_MAX = 30

/** Why a handle can't be used, or null when it can. The wording is shown under the field. */
export function handleProblem(handle: string): string | null {
  if (handle.length < HANDLE_MIN) return `Use at least ${HANDLE_MIN} characters.`
  if (handle.length > HANDLE_MAX) return `Use at most ${HANDLE_MAX} characters.`
  if (!/^[a-z0-9-]+$/.test(handle)) return 'Use lowercase letters, numbers and hyphens.'
  if (handle.startsWith('-') || handle.endsWith('-') || handle.includes('--')) return 'Put single hyphens between words.'
  if (reservedHandles.includes(handle)) return 'That word is kept for Standout.'
  return null
}

/** A starting point from the student's name: "Riya Sharma" becomes "riya-sharma". */
export function suggestHandle(name: string): string {
  const slug = name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, HANDLE_MAX).replace(/-+$/, '')
  return handleProblem(slug) ? '' : slug
}

/** Adds the profile link as the last line, above a signature block if the email has one. */
export function addProfileLine(body: string, url: string): string {
  if (body.includes(url)) return body
  const line = `More about me: ${url}`
  const signature = body.match(/\n\s*\n--\s*\n|\n--\s*\n/)
  if (!signature || signature.index === undefined) return `${body.replace(/\s+$/, '')}\n\n${line}`
  return `${body.slice(0, signature.index).replace(/\s+$/, '')}\n\n${line}${body.slice(signature.index)}`
}
