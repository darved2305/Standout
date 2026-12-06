import { ArrowDownRight, BriefcaseBusiness, Check, Clock3, FlaskConical, GraduationCap, Search } from 'lucide-react'
import { Field } from '@/components/ui/Input'
import { cn } from '@/lib/cn'
import { educationStages, interests, opportunities, type ProfileDraft } from '@/lib/profile/model'

const opportunityCards = [
  { id: 'internship', icon: GraduationCap, detail: 'Get experience while you study' },
  { id: 'first_role', icon: BriefcaseBusiness, detail: 'Start your career on a small team' },
  { id: 'part_time', icon: Clock3, detail: 'Work around your schedule' },
  { id: 'research', icon: FlaskConical, detail: 'Labs, fellowships, apprenticeships' },
  { id: 'exploring', icon: Search, detail: 'See what might be a good fit' },
] as const

export function GoalFields({ draft, update, error }: {
  draft: ProfileDraft
  update: (patch: Partial<ProfileDraft>) => void
  error: string
}) {
  return (
    <div className="space-y-(--ob-md)">
      <fieldset>
        <legend className="mb-(--ob-sm) text-sm font-semibold">What are you looking for?</legend>
        <div className="grid gap-(--ob-sm) min-[360px]:grid-cols-2">
          {opportunityCards.map(({ id, icon: Icon, detail }) => {
            const selected = draft.opportunities.includes(id)
            const other = draft.opportunities.filter((value) => value !== 'exploring')
            const disabled = id !== 'exploring' && !selected && other.length === 3
            return (
              <label key={id} className={cn(
                'relative flex min-h-(--ob-card) cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 sm:gap-3 sm:px-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink has-[:focus-visible]:ring-offset-2',
                selected ? 'border-ink bg-surface' : 'border-line-strong hover:bg-surface',
                disabled && 'cursor-default opacity-50',
                id === 'exploring' && 'min-[360px]:col-span-2',
              )}>
                <input className="sr-only" type="checkbox" checked={selected} disabled={disabled}
                  aria-label={opportunities[id]} onChange={() => {
                    const values = selected ? draft.opportunities.filter((value) => value !== id)
                      : id === 'exploring' ? ['exploring' as const] : [...other, id]
                    update({ opportunities: values })
                  }} />
                <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg sm:size-9', selected ? 'bg-ink text-white' : 'bg-surface text-ink')} aria-hidden>
                  <Icon className="size-[17px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{opportunities[id]}</span>
                  <span className="mt-0.5 text-xs leading-snug text-ink-muted min-[360px]:hidden sm:block">{detail}</span>
                </span>
                {selected && <Check className="size-4 shrink-0" aria-hidden />}
              </label>
            )
          })}
        </div>
        {error && <p className="mt-2 text-sm text-invalid" role="alert">{error}</p>}
      </fieldset>
      <fieldset>
        <legend className="mb-(--ob-sm) text-sm font-semibold">What kind of work interests you? <span className="ml-1 font-normal text-ink-muted">Optional</span></legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(interests).map(([key, label]) => {
            const id = key as keyof typeof interests
            const selected = draft.interests.includes(id)
            return (
              <label key={id} className={cn(
                'flex h-(--ob-chip) cursor-pointer items-center gap-1.5 rounded-full border px-3 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink has-[:focus-visible]:ring-offset-2',
                selected ? 'border-ink bg-ink text-white' : 'border-line-strong text-ink hover:bg-surface',
              )}>
                <input className="sr-only" type="checkbox" checked={selected} onChange={() =>
                  update({ interests: selected ? draft.interests.filter((value) => value !== id) : [...draft.interests, id] })
                } />
                {selected && <Check className="size-3.5" aria-hidden />}
                {label}
              </label>
            )
          })}
        </div>
      </fieldset>
      <Field label="Anything more specific? (optional)" name="direction" maxLength={120} value={draft.direction}
        className="h-(--ob-control) text-base sm:text-sm" placeholder="e.g. Climate tech, animation, or hardware"
        onChange={(event) => update({ direction: event.target.value })} />
    </div>
  )
}

export function BackgroundFields({ draft, update, error }: {
  draft: ProfileDraft
  update: (patch: Partial<ProfileDraft>) => void
  error: string
}) {
  return (
    <div className="space-y-(--ob-md)">
      <Field label="What should we call you?" name="display_name" value={draft.display_name} autoComplete="given-name" maxLength={80} required error={error}
        className="h-(--ob-control) text-base sm:text-sm" onChange={(event) => update({ display_name: event.target.value })} />
      <div>
        <label className="mb-2 block text-sm font-semibold" htmlFor="education-stage">Where are you now? <span className="ml-1 font-normal text-ink-muted">Optional</span></label>
        <select id="education-stage" name="education_stage" value={draft.education_stage ?? ''}
          className="h-(--ob-control) w-full rounded-lg border border-line-strong bg-canvas px-3 text-base outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 sm:text-sm"
          onChange={(event) => update({ education_stage: (event.target.value || null) as ProfileDraft['education_stage'] })}>
          <option value="">Select what fits you</option>
          {Object.entries(educationStages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div>
        <label className="mb-2 block text-sm font-semibold" htmlFor="candidate-background">Something you’ve worked on <span className="ml-1 font-normal text-ink-muted">Optional</span></label>
        <p id="background-hint" className="mb-(--ob-sm) text-sm leading-relaxed text-ink-muted">It could be a class project, a club, volunteering, paid work, or something you taught yourself.</p>
        <textarea id="candidate-background" name="background" aria-describedby="background-hint" maxLength={1000} rows={5}
          className="h-(--ob-note) min-h-[72px] w-full resize-y rounded-xl border border-line-strong bg-canvas p-3 text-base leading-relaxed outline-none placeholder:text-ink-muted focus:border-ink focus:ring-2 focus:ring-ink/10 sm:text-sm"
          value={draft.background} onChange={(event) => update({ background: event.target.value })}
          placeholder="I helped our college fest go paperless by building a simple check-in system for 300 attendees." />
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-muted"><ArrowDownRight className="size-3.5" aria-hidden /> A couple of sentences is plenty.</p>
      </div>
    </div>
  )
}
