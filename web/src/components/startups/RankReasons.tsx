import { Check, ChevronDown } from 'lucide-react'
import type { Groups } from '@/lib/startups/match'
import { WEIGHTS } from '@/lib/startups/match'
import { NOW } from '@/lib/startups/now'
import { RARITY } from '@/lib/startups/rarity'

const titles = { share: 'You share', fit: 'They are hiring for', now: 'Why now' } as const

/** The reasons for a match, in the three kinds the score is made of. */
export function RankReasons({ groups, perGroup = 2, className }: { groups: Groups; perGroup?: number; className?: string }) {
  const shown = (Object.keys(titles) as (keyof Groups)[]).filter((kind) => groups[kind].length > 0)
  if (!shown.length) return null
  return (
    <dl className={className ?? 'mt-3 space-y-2 text-[13px]'}>
      {shown.map((kind) => (
        <div key={kind}>
          <dt className="text-[11px] font-medium uppercase tracking-wide text-ink-subtle">{titles[kind]}</dt>
          <dd>
            <ul className="mt-0.5 space-y-1">
              {groups[kind].slice(0, perGroup).map((reason) => (
                <li key={reason.text} className="flex flex-wrap items-baseline gap-x-1.5">
                  <Check className="size-3.5 shrink-0 translate-y-0.5 text-verified" aria-hidden />
                  <span>{reason.text}</span>
                  {reason.note && <span className="rounded-md bg-likely-soft px-1.5 py-0.5 text-[11px] font-medium text-likely">{reason.note}</span>}
                </li>
              ))}
            </ul>
          </dd>
        </div>
      ))}
    </dl>
  )
}

const percent = (weight: number) => `${Math.round(weight * 100)}%`

/** Says how the ranking works, using the same numbers the code uses. */
export function HowRanked() {
  return (
    <details className="group mt-4 max-w-2xl rounded-xl border border-line-strong bg-canvas text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-xl px-4 py-2.5 font-medium outline-none focus-visible:ring-2 focus-visible:ring-ink/20 [&::-webkit-details-marker]:hidden">
        How this is ranked <ChevronDown className="size-4 text-ink-muted transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-3 border-t border-line px-4 py-3 text-[13px] leading-relaxed text-ink-muted">
        <ul className="space-y-2">
          <li><span className="font-medium text-ink">What you share, {percent(WEIGHTS.share)}.</span> A school, a past employer, a city, a skill or an interest that is on your resume and in the founder’s own bio. Things few founders have count for more than things many have.</li>
          <li><span className="font-medium text-ink">How well the roles fit, {percent(WEIGHTS.fit)}.</span> Open roles in the areas you picked and skills you have. A skill few companies ask for counts for more.</li>
          <li><span className="font-medium text-ink">Why now, {percent(WEIGHTS.now)}.</span> A fitting role posted in the last {NOW.freshDays} days, an internship open, a Y Combinator batch from the last {NOW.batchMonths} months, or a team of {NOW.smallTeam} or fewer.</li>
        </ul>
        <p>Rarity is counted across the founders and companies loaded here. A tie gets a “only a few share this” note when {RARITY.rareAt} founders or fewer have it. Even a common tie keeps {percent(RARITY.floor)} of its value.</p>
      </div>
    </details>
  )
}
