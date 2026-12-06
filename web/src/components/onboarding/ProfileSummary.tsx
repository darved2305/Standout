import { ArrowUpRight, Compass, Layers3, UserRound } from 'lucide-react'
import { educationStages, interests, opportunities, type ProfileDraft } from '@/lib/profile/model'

export function ProfileSummary({ draft }: { draft: ProfileDraft }) {
  const opportunity = draft.opportunities.map((id) => opportunities[id]).join(' · ')
  const direction = [...draft.interests.map((id) => interests[id]), draft.direction].filter(Boolean).join(' · ')
  return (
    <aside className="relative isolate hidden h-full min-h-0 overflow-hidden rounded-4xl bg-night p-10 lg:flex lg:flex-col lg:justify-between xl:p-12 [@media(max-height:680px)]:p-6">
      <img src="/media/bg/team.jpg" alt="" loading="lazy" decoding="async" className="absolute inset-0 -z-20 size-full object-cover" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-black/75 via-black/45 to-black/75" aria-hidden />
      <div className="flex items-center gap-2 text-sm font-medium text-white">
        <Compass className="size-[18px]" aria-hidden /> Your startup search
      </div>
      <div className="mx-auto my-8 w-full max-w-[440px] [@media(max-height:680px)]:my-4">
        <p className="display text-[44px] leading-[1.03] text-white xl:text-[54px] [@media(max-height:680px)]:text-[36px]">A starting point<br />that’s yours.</p>
        <div className="mt-8 rounded-3xl bg-canvas p-5 shadow-float sm:p-6">
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-surface text-ink" aria-hidden>
              {draft.display_name.trim() ? <span className="display text-xl uppercase">{[...draft.display_name.trim()][0]}</span> : <UserRound className="size-5" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{draft.display_name.trim() || 'Your profile'}</p>
              <p className="truncate text-sm text-ink-muted">{draft.education_stage ? educationStages[draft.education_stage] : 'Private to your account'}</p>
            </div>
            <ArrowUpRight className="size-4 shrink-0 text-ink-muted" aria-hidden />
          </div>
          <div className="mt-5 space-y-3 border-t border-line pt-4 text-sm">
            <p className="flex min-w-0 items-start gap-2.5 break-words text-ink-muted [overflow-wrap:anywhere]">
              <Compass className="mt-0.5 size-4 shrink-0" aria-hidden /> {opportunity || 'Roles you’d like to explore'}
            </p>
            <p className="flex min-w-0 items-start gap-2.5 break-words text-ink-muted [overflow-wrap:anywhere]">
              <Layers3 className="mt-0.5 size-4 shrink-0" aria-hidden /> {direction || 'Work you’re curious about'}
            </p>
          </div>
        </div>
      </div>
      <p className="max-w-[380px] text-sm leading-relaxed text-white/90 [@media(max-height:525px)]:hidden">Make room for what interests you and the work you’re proud of.</p>
    </aside>
  )
}
