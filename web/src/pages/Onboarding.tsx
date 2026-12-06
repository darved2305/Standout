import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, LockKeyhole } from 'lucide-react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { Logo } from '@/brand/Logo'
import { BackgroundFields, GoalFields } from '@/components/onboarding/ProfileFields'
import { ProfileReview } from '@/components/onboarding/ProfileReview'
import { ProfileSummary } from '@/components/onboarding/ProfileSummary'
import { Button } from '@/components/ui/Button'
import { SignOutButton } from '@/components/ui/SignOutButton'
import { accountPhoto } from '@/components/ui/UserAvatar'
import { useAuth } from '@/lib/auth/AuthProvider'
import { completedDestination, ProfileConflict, useCandidateProfile } from '@/lib/profile/context'
import { editValues, makeDraft, stepIndex, wizardSteps, type ProfileDraft } from '@/lib/profile/model'
import { cn } from '@/lib/cn'
import { FormAlert } from './AuthLayout'

const steps = [
  { label: 'Goals', title: 'What’s next for you?', description: 'Tell us what you’d like to do at a startup.' },
  { label: 'Background', title: 'Start with what you know.', description: 'Add a little about yourself and the work you’ve done so far.' },
  { label: 'Review', title: 'Your profile at a glance.', description: 'Check what you’ve shared before opening your workspace.' },
]

export default function Onboarding({ editing = false }: { editing?: boolean }) {
  const { profile, save, reload } = useCandidateProfile()
  const { session } = useAuth()
  const { step } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [draft, setDraft] = useState(() => makeDraft(profile, session?.user.user_metadata.full_name))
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
    document.title = `${editing ? 'Edit profile' : 'Set up your profile'} | Standout`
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
    if (index === 0) navigate(next)
    else navigate(stepPath(index - 1))
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || conflict) return
    if (index === 0 && draft.opportunities.length === 0) {
      setFieldError('Choose an option, or select Still exploring.')
      return
    }
    if (index === 1 && !draft.display_name.trim()) {
      setFieldError('Enter the name you use.')
      return
    }
    setError('')
    setPending(true)
    try {
      if (!editing || index < 2) await save(index + 1, editValues(index, draft))
      navigate(index === 2 ? next : stepPath(index + 1), { replace: index === 2 })
    } catch (failure) {
      if (failure instanceof ProfileConflict) {
        setConflict(true)
        setError('Your profile changed in another tab or device. Reload the saved version to continue.')
      } else {
        setError('We couldn’t save this step. Your answers are still here. Try again.')
      }
    } finally {
      setPending(false)
    }
  }

  const active = steps[index]
  return (
    <div className="onboarding grid min-h-dvh bg-canvas lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:items-start">
      <div className="flex min-w-0 flex-col px-5 pt-(--ob-edge) sm:px-9 lg:min-h-dvh xl:px-12">
        <header className="flex shrink-0 items-center justify-between gap-3">
          <Link to={editing ? '/app/profile' : '/'} className="w-fit" aria-label={editing ? 'Your profile' : 'Standout home'}><Logo /></Link>
          <SignOutButton />
        </header>
        <main className="mx-auto flex w-full max-w-[540px] flex-1 flex-col justify-center pt-(--ob-xl)">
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
          <h1 ref={heading} tabIndex={-1} className="display text-(length:--ob-title) leading-[1.06] tracking-tight outline-none">{active.title}</h1>
          <p className="mb-(--ob-lg) mt-(--ob-sm) text-[15px] leading-relaxed text-ink-muted">{editing && index === 2 ? 'Review the details saved to your profile.' : active.description}</p>
          <form onSubmit={onSubmit} noValidate aria-busy={pending}>
            <fieldset disabled={pending || conflict} className="min-w-0">
              {index === 0 && <GoalFields draft={draft} update={update} error={fieldError} />}
              {index === 1 && <BackgroundFields draft={draft} update={update} error={fieldError} />}
              {index === 2 && <ProfileReview draft={draft} editGoals={pending || conflict ? undefined : stepPath(0)} editBackground={pending || conflict ? undefined : stepPath(1)} />}
            </fieldset>
            {error && <div className="mt-4"><FormAlert>{error}</FormAlert></div>}
            {/* Pinned to the bottom of the window whenever the page is taller than the screen. */}
            <div data-onboarding-actions className="sticky bottom-0 z-10 mt-(--ob-lg) flex flex-wrap items-center justify-between gap-2 border-t border-line bg-canvas pb-(--ob-edge) pt-(--ob-md)">
              {index > 0 || editing
                ? <Button variant="ghost" disabled={pending || conflict} onClick={goBack} className="-ml-2"><ArrowLeft className="size-4" aria-hidden /> Back</Button>
                : <p className="flex items-center gap-1.5 text-xs text-ink-muted"><LockKeyhole className="size-3.5" aria-hidden /> Private profile</p>}
              {conflict
                ? <Button size="lg" onClick={reload}>Reload profile</Button>
                : <Button type="submit" size="lg" disabled={pending}>
                  {pending ? 'Saving…' : index < 2 ? 'Continue' : editing ? 'Back to profile' : 'Open workspace'}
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
