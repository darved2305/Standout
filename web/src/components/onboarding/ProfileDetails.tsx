import { Field } from '@/components/ui/Input'
import { educationStages, type ProfileDraft } from '@/lib/profile/model'
import { ResumeOverview } from './ResumeEditor'

export function ProfileDetails({ draft, update, error, unplaced }: {
  draft: ProfileDraft
  update: (patch: Partial<ProfileDraft>) => void
  error: string
  unplaced: number
}) {
  return (
    <div className="space-y-(--ob-md)">
      <div className="grid gap-(--ob-sm) sm:grid-cols-2">
        <Field label="What should we call you?" name="display_name" value={draft.display_name} autoComplete="name" maxLength={80} required error={error}
          className="h-(--ob-control) text-base sm:text-sm" onChange={(event) => update({ display_name: event.target.value })} />
        <div className="space-y-1.5">
          <label className="block text-sm font-medium" htmlFor="education-stage">Where are you now? <span className="font-normal text-ink-muted">Optional</span></label>
          <select id="education-stage" name="education_stage" value={draft.education_stage ?? ''}
            className="h-(--ob-control) w-full rounded-lg border border-line-strong bg-canvas px-3 text-base outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 sm:text-sm"
            onChange={(event) => update({ education_stage: (event.target.value || null) as ProfileDraft['education_stage'] })}>
            <option value="">Select what fits you</option>
            {Object.entries(educationStages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      </div>
      {draft.resume ? (
        <div>
          <p className="mb-(--ob-sm) text-sm font-semibold">From your resume</p>
          <ResumeOverview resume={draft.resume} unplaced={unplaced} onChange={(resume) => update({ resume })} />
        </div>
      ) : (
        <div>
          <label className="mb-2 block text-sm font-semibold" htmlFor="candidate-background">Something you’ve worked on <span className="ml-1 font-normal text-ink-muted">Optional</span></label>
          <p id="background-hint" className="mb-(--ob-sm) text-sm leading-relaxed text-ink-muted">A class project, a club, volunteering, paid work, or something you taught yourself.</p>
          <textarea id="candidate-background" name="background" aria-describedby="background-hint" maxLength={1000} rows={5}
            className="h-(--ob-note) min-h-[72px] w-full resize-y rounded-xl border border-line-strong bg-canvas p-3 text-base leading-relaxed outline-none placeholder:text-ink-muted focus:border-ink focus:ring-2 focus:ring-ink/10 sm:text-sm"
            value={draft.background} onChange={(event) => update({ background: event.target.value })}
            placeholder="I helped our college fest go paperless by building a simple check-in system for 300 attendees." />
        </div>
      )}
    </div>
  )
}
