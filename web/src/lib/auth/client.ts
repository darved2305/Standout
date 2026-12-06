import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  || import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
const authOptions = { flowType: 'pkce', detectSessionInUrl: false } as const

export const supabase = url && key ? createClient(url, key, { auth: authOptions }) : null

/** Recovery sessions remain in memory and never replace the normal browser session. */
export function createRecoveryClient() {
  if (!url || !key) return null
  return createClient(url, key, {
    auth: {
      ...authOptions,
      storageKey: 'standout-recovery',
      persistSession: false,
      autoRefreshToken: false,
    },
  })
}
