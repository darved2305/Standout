import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  || import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
const authOptions = { flowType: 'pkce', detectSessionInUrl: false } as const

export const supabase = url && key ? createClient(url, key, { auth: authOptions }) : null

let recoveryClient: SupabaseClient | undefined

/** Persist only the PKCE verifier so default recovery links can open in another tab. */
export function getRecoveryClient() {
  if (!url || !key) return null
  if (recoveryClient) return recoveryClient
  const memory = new Map<string, string>()
  recoveryClient = createClient(url, key, {
    auth: {
      ...authOptions,
      storageKey: 'standout-recovery',
      autoRefreshToken: false,
      storage: {
        getItem(name) {
          try {
            if (name.endsWith('-code-verifier')) return localStorage.getItem(name) ?? memory.get(name) ?? null
          } catch { /* The current tab can still use the memory copy. */ }
          return memory.get(name) ?? null
        },
        setItem(name, value) {
          memory.set(name, value)
          try {
            if (name.endsWith('-code-verifier')) localStorage.setItem(name, value)
          } catch { /* Browser storage is optional. */ }
        },
        removeItem(name) {
          memory.delete(name)
          try {
            if (name.endsWith('-code-verifier')) localStorage.removeItem(name)
          } catch { /* Browser storage is optional. */ }
        },
      },
    },
  })
  return recoveryClient
}
