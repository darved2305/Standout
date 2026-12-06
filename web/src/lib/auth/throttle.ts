/** A browser hint. Supabase Auth owns the actual rate limit. */
const key = 'standout.auth.failures'
let state = { count: 0, until: 0 }

function read() {
  try {
    const raw = sessionStorage.getItem(key)
    return raw ? JSON.parse(raw) as typeof state : state
  } catch {
    return state
  }
}

export function lockedForMs() {
  return Math.max(0, read().until - Date.now())
}

export function recordFailure() {
  const count = read().count + 1
  state = count >= 5 ? { count: 0, until: Date.now() + 60_000 } : { count, until: 0 }
  try { sessionStorage.setItem(key, JSON.stringify(state)) } catch { /* Browser storage is optional. */ }
}

export function clearFailures() {
  state = { count: 0, until: 0 }
  try { sessionStorage.removeItem(key) } catch { /* Browser storage is optional. */ }
}
