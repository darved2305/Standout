import { fileURLToPath, URL } from 'node:url'
import { Buffer } from 'node:buffer'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

const root = fileURLToPath(new URL('.', import.meta.url))

function isPrivateSupabaseKey(value: string) {
  if (value.startsWith('sb_secret_')) return true
  const payload = value.split('.')[1]
  if (!payload) return false
  try {
    const claims: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    return Boolean(claims && typeof claims === 'object' && 'role' in claims && claims.role === 'service_role')
  } catch {
    return false
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, root, 'VITE_')
  for (const name of ['VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_SUPABASE_ANON_KEY']) {
    if (isPrivateSupabaseKey(env[name]?.trim() ?? '')) {
      throw new Error(`${name} must use a public Supabase key. Remove the private key from frontend configuration.`)
    }
  }

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
        // Resume rules shared with the Supabase functions, so the browser and the server agree.
        '@shared': fileURLToPath(new URL('../supabase/functions/_shared', import.meta.url)),
      },
    },
    server: { fs: { allow: ['.', '../supabase/functions/_shared'] } },
  }
})
