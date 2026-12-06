import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, LockKeyhole } from 'lucide-react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { Logo } from '@/brand/Logo'
import { GoalFields } from '@/components/onboarding/ProfileFields'
import { ProfileDetails } from '@/components/onboarding/ProfileDetails'
import { ProfileSummary } from '@/components/onboarding/ProfileSummary'
import { ResumeStep } from '@/components/onboarding/ResumeStep'
import { Button } from '@/components/ui/Button'
import { SignOutButton } from '@/components/ui/SignOutButton'
import { accountPhoto } from '@/components/ui/UserAvatar'
import { useAuth } from '@/lib/auth/AuthProvider'
import { supabase } from '@/lib/auth/client'
import { completedDestination, ProfileConflict, useCandidateProfile } from '@/lib/profile/context'
import { editValues, makeDraft, stepIndex, wizardSteps, type ProfileDraft } from '@/lib/profile/model'
import type { ParsedDocument } from '@/lib/resume/api'
import { cn } from '@/lib/cn'
import { FormAlert } from './AuthLayout'

const steps = [
  { label: 'Resume', title: 'Start with your resume.', description: 'We’ll fill in your profile from it. You can check and change everything next.' },
  { label: 'Profile', title: 'Check your details.', description: 'This is what we read from your resume. Fix anything that’s off.' },
  { label: 'Goals', title: 'What’s next for you?', description: 'Tell us what you’d like to do at a startup.' },
]

/** The parse result for the profile's resume, read back after a reload. */
function useResumeDocument(id: string | null, current: ParsedDocument | null) {
  const [document, setDocument] = useState<ParsedDocument | null>(current)
  useEffect(() => {
    if (!id || !supabase || document?.id === id) return
    let active = true
    void supabase.from('resume_documents').select('id, status, method, model, resume, report, timings, file_name, mime_type, page_count, source')
      .eq('id', id).maybeSingle().then(({ data }) => { if (active && data?.status === 'parsed') setDocument(data as ParsedDocument) })
    return () => { active = false }
  }, [id, document?.id])
  return [document?.id === id ? document : null, setDocument] as const
}

export default function Onboarding({ editing = false }: { editing?: boolean }) {
  const { profile, save, reload } = useCandidateProfile()
  const { session } = useAuth()
  const { step } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [draft, setDraft] = useState(() => makeDraft(profile, session?.user.user_metadata.full_name))
  const [document, setDocument] = useResumeDocument(draft.resume_document_id ?? null, null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [conflict, setConflict] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const lastShown = useRef<string>(undefined)
  const resume = editing ? 0 : (profile?.next_step ?? 1) - 1
  const index = stepIndex(step)
  const unlocked = editing ? 2 : resume
  const current = index < 0 || index > unlocked ? resume : index
  const next = editing ? '/app/profile' : completedDestination(params.get('next'))
  const base = editing ? '/app/profile/edit' : '/app/onboarding'
  const query = editing || next === '/app' ? '' : `?next=${encodeURIComponent(next)}`

  function stepPath(i: number) {
    return `${base}/${wizardSteps[i]}${query}`
  }

  useEffect(() => {
    if (!step || lastShown.current === step) return
    lastShown.current = step
    document_title(editing)
    heading.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [editing, step])

  if (index !== current) return <Navigate to={stepPath(current)} replace />

  function update(patch: Partial<ProfileDraft>) {
    setDraft((previous) => ({ ...previous, ...patch }))
    setFieldError('')
    if (!conflict) setError('')
  }

  function goBack() {
    setFieldError('')
    setError('')
    if (index === 0 || editing) navigate(editing ? '/app/profile' : next)
    else navigate(stepPath(index - 1))
  }

  async function commit(stepNumber: number, values: Record<string, unknown>) {
    setError('')
    setPending(true)
    try {
      const saved = await save(stepNumber, values)
      // The server copies the parsed resume into the profile; use its version from here on.
      setDraft((previous) => ({ ...previous, resume: saved.resume, resume_document_id: saved.resume_document_id, display_name: previous.display_name || saved.display_name }))
      if (editing) navigate('/app/profile', { replace: true })
      else navigate(stepNumber === 3 ? next : stepPath(stepNumber), { replace: stepNumber === 3 })
    } catch (failure) {
      if (failure instanceof ProfileConflict) {
        setConflict(true)
        setError('Your profile changed in another tab or device. Reload the saved version to continue.')
      } else {
        console.warn('profile_save_failed', { step: stepNumber, error: failure instanceof Error ? failure.message : failure })
        setError('We couldn’t save this step. Your answers are still here. Try again.')
      }
    } finally {
      setPending(false)
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || conflict) return
    if (index === 0 && !draft.resume_document_id) {
      setFieldError('Upload or paste your resume, or choose “I don’t have a resume yet”.')
      return
    }
    if (index === 1 && !draft.display_name.trim()) {
      setFieldError('Enter the name you use.')
      return
    }
    if (index === 2 && draft.opportunities.length === 0) {
      setFieldError('Choose an option, or select Still exploring.')
      return
    }
    await commit(index + 1, editValues(index, draft))
  }

  const active = steps[index]
  const description = index === 1 && !draft.resume ? 'Add a little about yourself and the work you’ve done so far.' : active.description
  const primary = editing ? 'Save' : index < 2 ? 'Continue' : 'Open workspace'
  return (
    <div className="onboarding grid min-h-dvh bg-canvas lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:items-start">
      <div className="flex min-w-0 flex-col px-5 pt-(--ob-edge) sm:px-9 lg:min-h-dvh xl:px-12">
        <header className="flex shrink-0 items-center justify-between gap-3">
          <Link to={editing ? '/app/profile' : '/'} className="w-fit" aria-label={editing ? 'Your profile' : 'Standout home'}><Logo /></Link>
          <SignOutButton />
        </header>
        <main className="mx-auto flex w-full max-w-[580px] flex-1 flex-col justify-center pt-(--ob-xl)">
          {!editing && (
            <nav aria-label="Profile setup progress" className="mb-(--ob-lg)">
              <ol className="grid grid-cols-3 gap-2">
                {steps.map(({ label }, i) => (
                  <li key={label} aria-current={i === index ? 'step' : undefined}>
                    <span className={cn('mb-2 block h-[3px] rounded-full', i <= index ? 'bg-ink' : 'bg-surface-2')} aria-hidden />
                    <span className={cn('flex items-center gap-1.5 text-xs', i === index ? 'font-semibold text-ink' : 'text-ink-muted')}>
                      {i < index && <Check className="size-3 shrink-0" aria-hidden />}
                      {label}
                    </span>
                  </li>
                ))}
              </ol>
            </nav>
          )}
          <h1 ref={heading} tabIndex={-1} className="display text-(length:--ob-title) leading-[1.06] tracking-tight outline-none">{active.title}</h1>
          <p className="mb-(--ob-lg) mt-(--ob-sm) text-[15px] leading-relaxed text-ink-muted">{description}</p>
          <form onSubmit={onSubmit} noValidate aria-busy={pending}>
            <fieldset disabled={conflict} className="min-w-0">
              {index === 0 && (
                <ResumeStep
                  document={document}
                  disabled={pending || conflict}
                  onParsed={(parsed) => {
                    setDocument(parsed)
                    update({ resume_document_id: parsed.id, resume: parsed.resume, display_name: draft.display_name || (parsed.resume.basics.name ?? '').slice(0, 80) })
                  }}
                  onSkip={() => {
                    setDocument(null)
                    update({ resume_document_id: null, resume: null })
                    void commit(1, { resume_document_id: null })
                  }}
                />
              )}
              {index === 1 && <ProfileDetails draft={draft} update={update} error={fieldError} unplaced={document?.report.unplaced.length ?? 0} />}
              {index === 2 && <GoalFields draft={draft} update={update} error={fieldError} />}
              {index === 0 && fieldError && <p className="mt-2 text-sm text-invalid" role="alert">{fieldError}</p>}
            </fieldset>
            {error && <div className="mt-4"><FormAlert>{error}</FormAlert></div>}
            {/* Pinned to the bottom of the window whenever the page is taller than the screen. */}
            <div data-onboarding-actions className="sticky bottom-0 z-10 mt-(--ob-lg) flex flex-wrap items-center justify-between gap-2 border-t border-line bg-canvas pb-(--ob-edge) pt-(--ob-md)">
              {index > 0 || editing
                ? <Button variant="ghost" disabled={pending || conflict} onClick={goBack} className="-ml-2"><ArrowLeft className="size-4" aria-hidden /> {editing ? 'Cancel' : 'Back'}</Button>
                : <p className="flex items-center gap-1.5 text-xs text-ink-muted"><LockKeyhole className="size-3.5" aria-hidden /> Only you can see your resume</p>}
              {conflict
                ? <Button size="lg" onClick={reload}>Reload profile</Button>
                : <Button type="submit" size="lg" disabled={pending}>
                  {pending ? 'Saving…' : primary}
                  {!pending && <ArrowRight className="size-4" aria-hidden />}
                </Button>}
            </div>
          </form>
        </main>
      </div>
      <div className="hidden p-3 lg:sticky lg:top-0 lg:block lg:h-dvh"><ProfileSummary draft={draft} photo={accountPhoto(session?.user)} /></div>
    </div>
  )
}

function document_title(editing: boolean) {
  window.document.title = `${editing ? 'Edit profile' : 'Set up your profile'} | Standout`
}
