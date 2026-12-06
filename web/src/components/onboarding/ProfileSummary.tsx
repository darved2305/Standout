import { ArrowUpRight, BriefcaseBusiness, Compass, GraduationCap, Layers3 } from 'lucide-react'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { educationStages, interests, opportunities, type ProfileDraft } from '@/lib/profile/model'

export function ProfileSummary({ draft, photo }: { draft: ProfileDraft; photo?: string }) {
  const resume = draft.resume
  const opportunity = draft.opportunities.map((id) => opportunities[id]).join(' · ')
  const direction = [...draft.interests.map((id) => interests[id]), draft.direction].filter(Boolean).join(' · ')
  const role = resume?.experience[0]
  const school = resume?.education[0]
  const headline = resume?.basics.headline
    ?? (role ? [role.title, role.organization].filter(Boolean).join(' at ') : null)
  const skills = resume?.skills.flatMap((group) => group.items).slice(0, 6) ?? []
  const subtitle = headline || (draft.education_stage ? educationStages[draft.education_stage] : 'Private to your account')
  return (
    <aside className="relative isolate hidden h-full min-h-0 overflow-hidden rounded-4xl bg-night p-10 lg:flex lg:flex-col lg:justify-between xl:p-12 [@media(max-height:680px)]:p-6">
      <img src="/media/bg/team.jpg" alt="" loading="lazy" decoding="async" className="absolute inset-0 -z-20 size-full object-cover" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/75 via-black/45 to-black/75" aria-hidden />
      <div className="flex items-center gap-2 text-sm font-medium text-white">
        <Compass className="size-[18px]" aria-hidden /> Your startup search
      </div>
      <div className="mx-auto my-8 w-full max-w-[440px] [@media(max-height:680px)]:my-4">
        <p className="display text-[44px] leading-[1.03] text-white xl:text-[54px] [@media(max-height:760px)]:text-[36px]">A starting point<br />that’s yours.</p>
        <div className="mt-8 rounded-3xl bg-canvas p-5 shadow-float sm:p-6 [@media(max-height:760px)]:mt-5">
          <div className="flex items-center gap-3">
            <UserAvatar name={draft.display_name} photo={photo} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{draft.display_name.trim() || 'Your profile'}</p>
              <p className="truncate text-sm text-ink-muted">{subtitle}</p>
            </div>
            <ArrowUpRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
          </div>
          <div className="mt-5 space-y-3 border-t border-line pt-4 text-sm">
            {school && (
              <p className="flex min-w-0 items-start gap-2.5 text-ink-muted [overflow-wrap:anywhere]">
                <GraduationCap className="mt-0.5 size-4 shrink-0" aria-hidden /> {[school.degree, school.institution].filter(Boolean).join(', ')}
              </p>
            )}
            {resume && resume.experience.length + resume.projects.length > 0 && (
              <p className="flex min-w-0 items-start gap-2.5 text-ink-muted">
                <BriefcaseBusiness className="mt-0.5 size-4 shrink-0" aria-hidden />
                {[resume.experience.length && `${resume.experience.length} ${resume.experience.length === 1 ? 'role' : 'roles'}`,
                  resume.projects.length && `${resume.projects.length} ${resume.projects.length === 1 ? 'project' : 'projects'}`].filter(Boolean).join(' · ')}
              </p>
            )}
            <p className="flex min-w-0 items-start gap-2.5 text-ink-muted [overflow-wrap:anywhere]">
              <Compass className="mt-0.5 size-4 shrink-0" aria-hidden /> {opportunity || 'Roles you’d like to explore'}
            </p>
            <p className="flex min-w-0 items-start gap-2.5 text-ink-muted [overflow-wrap:anywhere]">
              <Layers3 className="mt-0.5 size-4 shrink-0" aria-hidden /> {direction || 'Work you’re curious about'}
            </p>
            {skills.length > 0 && (
              <ul className="flex flex-wrap gap-1.5 pt-1" aria-label="Skills from your resume">
                {skills.map((skill) => <li key={skill} className="rounded-full bg-surface px-2.5 py-1 text-xs text-ink">{skill}</li>)}
              </ul>
            )}
          </div>
        </div>
      </div>
      <p className="max-w-[380px] text-sm leading-relaxed text-white/90 [@media(max-height:760px)]:hidden">Make room for what interests you and the work you’re proud of.</p>
    </aside>
  )
}
