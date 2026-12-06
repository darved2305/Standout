import { useEffect } from 'react'
import { ArrowUpRight, LockKeyhole } from 'lucide-react'
import { ButtonLink } from '@/components/ui/Button'
import { ProfileReview } from '@/components/onboarding/ProfileReview'
import { useCandidateProfile } from '@/lib/profile/context'

export default function AppHome({ profilePage = false }: { profilePage?: boolean }) {
  const { profile } = useCandidateProfile()
  useEffect(() => { document.title = profilePage ? 'Your profile | Standout' : 'Workspace | Standout' }, [profilePage])
  if (!profile) return null
  return (
    <main className="mx-auto max-w-6xl px-5 pb-12 pt-10 sm:px-8 sm:pt-16">
      <div className="max-w-2xl">
        <div className="mb-6 flex w-fit items-center gap-2 rounded-full border border-line-strong bg-canvas px-3 py-1.5 text-xs font-medium">
          <LockKeyhole className="size-3.5" aria-hidden /> Private profile
        </div>
        <h1 className="display break-words text-4xl leading-[1.08] sm:text-5xl">{profilePage ? 'Your profile' : `Welcome, ${profile.display_name}.`}</h1>
        <p className="mb-7 mt-3 text-[15px] leading-relaxed text-ink-muted">
          {profilePage ? 'Update what you’re looking for or add something you’ve worked on.' : 'Your workspace is ready. Here’s what you’ve saved about the work you want to do.'}
        </p>
        <ProfileReview draft={profile} />
        <ButtonLink to={profilePage ? '/app/profile/edit' : '/app/profile'} size="lg" className="mt-6">
          {profilePage ? 'Edit profile' : 'Open profile'} <ArrowUpRight className="size-4" aria-hidden />
        </ButtonLink>
      </div>
    </main>
  )
}
