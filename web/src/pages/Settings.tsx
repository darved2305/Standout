import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Download, FileText, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/Button'
import { useAuth } from '@/lib/auth/AuthProvider'
import { supabase } from '@/lib/auth/client'
import { useCandidateProfile } from '@/lib/profile/context'
import { FormAlert } from './AuthLayout'

const CONFIRM = 'delete my account'

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line-strong bg-canvas p-5 sm:p-6">
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-ink-muted">{description}</p>
      <div className="mt-5">{children}</div>
    </section>
  )
}

export default function Settings() {
  const { session } = useAuth()
  const { profile } = useCandidateProfile()
  const navigate = useNavigate()
  const [busy, setBusy] = useState<'export' | 'file' | 'delete'>()
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState('')
  useEffect(() => { document.title = 'Settings | Standout' }, [])

  const user = session?.user
  const providers = (user?.identities ?? []).map((identity) => identity.provider === 'google' ? 'Google' : 'Email and password')

  async function exportData() {
    if (!supabase || !user) return
    setBusy('export'); setError('')
    const [{ data: savedProfile, error: profileError }, { data: documents, error: documentError }] = await Promise.all([
      supabase.from('candidate_profiles').select('*').eq('user_id', user.id).maybeSingle(),
      supabase.from('resume_documents').select('id, source, file_name, mime_type, byte_size, page_count, status, method, model, resume, report, created_at, parsed_at').eq('user_id', user.id).order('created_at'),
    ])
    setBusy(undefined)
    if (profileError || documentError) return setError('We couldn’t prepare your data. Try again.')
    const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), account: { id: user.id, email: user.email, created_at: user.created_at }, profile: savedProfile, resume_documents: documents }, null, 2)], { type: 'application/json' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'standout-data.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }

  async function openResume() {
    if (!supabase || !profile?.resume_document_id) return
    setBusy('file'); setError('')
    const { data: document } = await supabase.from('resume_documents').select('storage_path').eq('id', profile.resume_document_id).maybeSingle()
    const { data, error: signError } = document?.storage_path
      ? await supabase.storage.from('resumes').createSignedUrl(document.storage_path, 60, { download: true })
      : { data: null, error: new Error('missing') }
    setBusy(undefined)
    if (signError || !data) return setError('We couldn’t find your original file.')
    window.location.assign(data.signedUrl)
  }

  async function deleteAccount(event: FormEvent) {
    event.preventDefault()
    if (!supabase || confirm.trim().toLowerCase() !== CONFIRM) return
    setBusy('delete'); setError('')
    const { data } = await supabase.auth.getSession()
    const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/account-delete`, {
      method: 'POST',
      headers: { authorization: `Bearer ${data.session?.access_token}`, 'content-type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
      body: JSON.stringify({ confirm: CONFIRM }),
    }).catch(() => null)
    if (!response?.ok) {
      setBusy(undefined)
      return setError('We couldn’t delete your account. Try again.')
    }
    await supabase.auth.signOut({ scope: 'local' })
    navigate('/', { replace: true })
  }

  return (
    <main className="mx-auto max-w-3xl px-5 pb-16 pt-10 sm:px-8 sm:pt-14">
      <h1 className="display text-4xl leading-[1.08]">Settings</h1>
      {error && <div className="mt-6"><FormAlert>{error}</FormAlert></div>}
      <div className="mt-8 space-y-4">
        <Section title="Account" description="How you sign in to Standout.">
          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <div><dt className="text-ink-muted">Email</dt><dd className="mt-0.5 font-medium [overflow-wrap:anywhere]">{user?.email}</dd></div>
            <div><dt className="text-ink-muted">Sign-in</dt><dd className="mt-0.5 font-medium">{providers.join(', ') || 'Email and password'}</dd></div>
            <div><dt className="text-ink-muted">Member since</dt><dd className="mt-0.5 font-medium">{user?.created_at ? new Date(user.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : ''}</dd></div>
          </dl>
        </Section>

        <Section title="Your data" description="Download everything Standout stores about you, or the resume you uploaded.">
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={busy === 'export'} onClick={exportData}><Download className="size-4" aria-hidden /> {busy === 'export' ? 'Preparing…' : 'Download my data'}</Button>
            {profile?.resume_document_id && (
              <Button variant="ghost" disabled={busy === 'file'} onClick={openResume}><FileText className="size-4" aria-hidden /> {busy === 'file' ? 'Opening…' : 'Download my resume file'}</Button>
            )}
          </div>
        </Section>

        <Section title="Delete account" description="This removes your profile, your resumes and your account. It can’t be undone.">
          <form onSubmit={deleteAccount} className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1">
              <span className="mb-1.5 block text-sm">Type <strong className="font-semibold">{CONFIRM}</strong> to confirm</span>
              <input value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="off"
                className="h-10 w-full rounded-lg border border-line-strong bg-canvas px-3 text-base outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 sm:text-sm" />
            </label>
            <Button type="submit" disabled={busy === 'delete' || confirm.trim().toLowerCase() !== CONFIRM} className="bg-invalid text-white hover:bg-invalid/90">
              <Trash2 className="size-4" aria-hidden /> {busy === 'delete' ? 'Deleting…' : 'Delete account'}
            </Button>
          </form>
        </Section>
      </div>
    </main>
  )
}
