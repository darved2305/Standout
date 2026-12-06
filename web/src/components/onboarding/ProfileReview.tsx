import { BriefcaseBusiness, Compass, UserRound } from 'lucide-react'
import { Link } from 'react-router'
import { educationStages, interests, opportunities, type ProfileDraft } from '@/lib/profile/model'

export function ProfileReview({ draft, editGoals, editBackground }: {
  draft: ProfileDraft
  editGoals?: string
  editBackground?: string
}) {
  const goals = draft.opportunities.map((id) => opportunities[id]).join(' · ')
  const direction = [...draft.interests.map((id) => interests[id]), draft.direction].filter(Boolean).join(' · ')
  return (
    <dl className="divide-y divide-line rounded-2xl border border-line-strong bg-canvas px-4 sm:px-5">
      <div className="flex gap-3 py-4">
        <BriefcaseBusiness className="mt-0.5 size-[18px] shrink-0 text-ink-muted" aria-hidden />
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <dt className="text-sm font-semibold">Looking for</dt>
          <dd className="mt-1 text-sm text-ink-muted">{goals}</dd>
        </div>
        {editGoals && <Link to={editGoals} aria-label="Edit opportunities" className="h-fit text-sm font-medium underline underline-offset-4">Edit</Link>}
      </div>
      <div className="flex gap-3 py-4">
        <Compass className="mt-0.5 size-[18px] shrink-0 text-ink-muted" aria-hidden />
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <dt className="text-sm font-semibold">Interests</dt>
          <dd className="mt-1 text-sm text-ink-muted">{direction || 'Open to exploring'}</dd>
        </div>
        {editGoals && <Link to={editGoals} aria-label="Edit interests" className="h-fit text-sm font-medium underline underline-offset-4">Edit</Link>}
      </div>
      <div className="flex gap-3 py-4">
        <UserRound className="mt-0.5 size-[18px] shrink-0 text-ink-muted" aria-hidden />
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <dt className="text-sm font-semibold">Background</dt>
          <dd className="mt-1 text-sm text-ink-muted">
            {[draft.display_name, draft.education_stage ? educationStages[draft.education_stage] : null].filter(Boolean).join(' · ')}
          </dd>
          {draft.background && <dd className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink">{draft.background}</dd>}
        </div>
        {editBackground && <Link to={editBackground} aria-label="Edit background" className="h-fit text-sm font-medium underline underline-offset-4">Edit</Link>}
      </div>
    </dl>
  )
}
