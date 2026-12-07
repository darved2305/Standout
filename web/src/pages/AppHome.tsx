import { useEffect } from 'react'
import { ArrowUpRight, FileText, LockKeyhole, Pencil } from 'lucide-react'
import { ButtonLink } from '@/components/ui/Button'
import { PublicProfilePanel } from '@/components/profile/PublicProfilePanel'
import { ResumeView } from '@/components/profile/ResumeView'
import { summarize } from '@/components/onboarding/ResumeStep'
import { useCandidateProfile } from '@/lib/profile/context'
import { educationStages, interests, opportunities } from '@/lib/profile/model'

export default function AppHome({ profilePage = false }: { profilePage?: boolean }) {
  const { profile } = useCandidateProfile()
  useEffect(() => { document.title = profilePage ? 'Your profile | Standout' : 'Workspace | Standout' }, [profilePage])
  if (!profile) return null
  const resume = profile.resume
  const goals = profile.opportunities.map((id) => opportunities[id]).join(' · ')
  const focus = [...profile.interests.map((id) => interests[id]), profile.direction].filter(Boolean).join(' · ')
  const found = resume ? summarize({ resume } as never) : ''

  return (
    <main className="mx-auto max-w-4xl px-5 pb-16 pt-10 sm:px-8 sm:pt-14">
      <div className="mb-6 flex w-fit items-center gap-2 rounded-full border border-line-strong bg-canvas px-3 py-1.5 text-xs font-medium">
        <LockKeyhole className="size-3.5" aria-hidden /> Private profile
      </div>
      <h1 className="display break-words text-4xl leading-[1.08] sm:text-5xl">{profilePage ? 'Your profile' : `Welcome, ${profile.display_name}.`}</h1>
      <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-ink-muted">
        {profilePage ? 'This is what founders will see you through. Keep it accurate.' : 'Your profile is saved. Founder matching uses it next.'}
      </p>

      <div className="mt-8 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-line-strong bg-canvas p-4">
          <p className="text-xs font-medium text-ink-muted">Looking for</p>
          <p className="mt-1 text-sm font-semibold">{goals}</p>
          {focus && <p className="mt-1 text-sm text-ink-muted">{focus}</p>}
        </div>
        <div className="rounded-2xl border border-line-strong bg-canvas p-4">
          <p className="text-xs font-medium text-ink-muted">Where you are</p>
          <p className="mt-1 text-sm font-semibold">{profile.education_stage ? educationStages[profile.education_stage] : 'Not added'}</p>
        </div>
        <div className="rounded-2xl border border-line-strong bg-canvas p-4">
          <p className="text-xs font-medium text-ink-muted">Resume</p>
          <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold"><FileText className="size-4" aria-hidden /> {resume ? 'Added' : 'Not added'}</p>
          {found && <p className="mt-1 text-sm text-ink-muted">{found}</p>}
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <ButtonLink to="/app/profile/edit/profile" size="lg"><Pencil className="size-4" aria-hidden /> Edit details</ButtonLink>
        <ButtonLink to="/app/profile/edit/resume" size="lg" variant="secondary">{resume ? 'Replace resume' : 'Add your resume'}</ButtonLink>
        <ButtonLink to="/app/profile/edit/goals" size="lg" variant="ghost">Change goals</ButtonLink>
        {!profilePage && <ButtonLink to="/app/profile" size="lg" variant="ghost">Open profile <ArrowUpRight className="size-4" aria-hidden /></ButtonLink>}
      </div>

      {profilePage && <PublicProfilePanel />}

      {profilePage && (
        <div className="mt-10 rounded-3xl border border-line-strong bg-canvas p-6 sm:p-8">
          {resume ? <ResumeView resume={resume} /> : (
            <p className="text-sm text-ink-muted">{profile.background || 'Add your resume to fill in your experience, projects and skills.'}</p>
          )}
        </div>
      )}
    </main>
  )
}
