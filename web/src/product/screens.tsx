import { motion, AnimatePresence } from 'motion/react'
import {
  Search,
  Plus,
  Check,
  CircleAlert,
  FileText,
  ArrowUp,
  Clock,
  ExternalLink,
  Link2,
  MoreHorizontal,
  Quote,
  RotateCw,
  Mail,
  CircleCheck,
  ChevronRight,
} from 'lucide-react'
import { founders, byId, draft, pipeline, userFacts, projectIdeas } from '@/data/demo'
import { StatusBadge } from '@/components/ui/Pill'
import { LogoGlyph } from '@/brand/Logo'
import { cn } from '@/lib/cn'
import { Avatar } from './frame'
import { PageHeader } from './AppShell'

const btnDark = 'inline-flex shrink-0 whitespace-nowrap h-8 items-center gap-1.5 rounded-[10px] border border-ink bg-ink px-3 text-[13px] font-medium text-white shadow-button'
const btnLight = 'inline-flex shrink-0 whitespace-nowrap h-8 items-center gap-1.5 rounded-[10px] border border-line-strong bg-canvas px-3 text-[13px] font-medium text-ink shadow-soft'

/* Home: Ask Standout ------------------------------------------------- */
export function AskScreen({ typed = '' }: { typed?: string }) {
  return (
    <div className="flex h-full min-h-[560px] flex-col">
      <div className="flex h-12 items-center border-b border-line px-5 text-[14px] font-medium">New chat</div>
      <div className="flex flex-1 flex-col items-center justify-center px-10">
        <h2 className="display text-[38px] text-ink/85">Ask Standout</h2>
        <div className="mt-5 flex h-12 w-full max-w-[560px] items-center gap-3 rounded-full border border-line-strong bg-canvas pl-4 pr-1.5 shadow-soft">
          <LogoGlyph className="size-5 text-ink/70" />
          <span className={cn('flex-1 text-[14px]', typed ? 'text-ink' : 'text-ink-subtle')}>
            {typed || 'Ask anything...'}
            {typed ? <span className="ml-px inline-block h-4 w-px translate-y-0.5 animate-pulse bg-ink" /> : null}
          </span>
          <span className="grid size-9 place-items-center rounded-full bg-ink text-white">
            <ArrowUp className="size-4" />
          </span>
        </div>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {['Who should I write to this week?', 'Tailor my CV for Lumen', 'Why is Kite ranked lower?'].map((s) => (
            <span key={s} className="rounded-full border border-line-strong px-3 py-1 text-[12.5px] text-ink-muted">
              {s}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

/* Assistant conversation with a table answer ------------------------- */
export function AssistantScreen({ typed, asked = false, answered }: { typed: string; asked?: boolean; answered: boolean }) {
  const question = 'Who should I write to this week?'
  return (
    <div className="flex h-full min-h-[560px] flex-col">
      <div className="flex-1 overflow-hidden px-16 pt-10">
        <h2 className="display text-[28px]">Assistant</h2>
        {asked ? (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-8 flex justify-end">
            <span className="rounded-2xl bg-surface px-4 py-2.5 text-[15px]">{question}</span>
          </motion.div>
        ) : null}
        <AnimatePresence>
          {answered && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="mt-6 max-w-[760px] text-[15px] leading-relaxed">
              <p className="flex items-center gap-1.5 text-[13px] text-ink-muted">
                <CircleCheck className="size-3.5" /> Looked up 152 founders and your 14 facts <ChevronRight className="size-3.5" />
              </p>
              <p className="mt-2">Three founders stand out this week. Each has a fresh reason to hear from you.</p>
              <table data-film="answer-table" className="mt-4 w-full text-left text-[14px]">
                <thead>
                  <tr className="border-b border-line-strong">
                    <th className="pb-2 font-semibold">Founder</th>
                    <th className="pb-2 font-semibold">Why now</th>
                    <th className="pb-2 font-semibold">Email</th>
                  </tr>
                </thead>
                <tbody>
                  {founders.slice(0, 3).map((f) => (
                    <tr key={f.id} className="border-b border-line-strong">
                      <td className="py-2.5">
                        <span className="flex items-center gap-2">
                          <Avatar src={f.photo} name={f.name} className="size-6 ring-0" />
                          {f.name}, {f.startup}
                        </span>
                      </td>
                      <td className="py-2.5 text-ink-muted">{f.whyNow}</td>
                      <td className="py-2.5">
                        <StatusBadge status={f.email} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div data-film="ask-input" className="mx-16 mb-6 flex h-12 items-center gap-3 rounded-full border border-line-strong pl-4 pr-1.5 shadow-soft">
        <LogoGlyph className="size-5 text-ink/70" />
        <span className={cn('flex-1 text-[14px]', typed && !asked ? 'text-ink' : 'text-ink-subtle')}>
          {typed && !asked ? typed : 'Ask anything...'}
          {typed && !asked ? <span className="ml-px inline-block h-4 w-px translate-y-0.5 bg-ink" /> : null}
        </span>
        <span data-film="ask-send" className="grid size-9 place-items-center rounded-full bg-ink text-white">
          <ArrowUp className="size-4" />
        </span>
      </div>
    </div>
  )
}

/* Discover --------------------------------------------------------- */
export function DiscoverScreen({ selected, rows = 5 }: { selected?: string; rows?: number }) {
  return (
    <div className="min-h-[560px]">
      <PageHeader
        title="Discover"
        subtitle="Founders ranked for you, with the reasons behind each match."
        actions={
          <>
            <span className="flex h-8 w-52 items-center gap-2 rounded-[10px] border border-line-strong px-2.5 text-[13px] text-ink-subtle">
              <Search className="size-3.5" /> Seed fintech in Bengaluru
            </span>
            <span data-film="draft" className={btnDark}>
              <Plus className="size-3.5" /> New draft
            </span>
          </>
        }
      />
      <div className="mx-8 mb-3 flex items-center justify-between rounded-xl bg-surface px-4 py-2.5 text-[13px]">
        <span className="font-medium">Daily limit: 12 emails left today</span>
        <span className="text-ink-muted">Fewer, better emails get more replies.</span>
      </div>
      <div className="mx-8 overflow-hidden rounded-2xl border border-line-strong">
        {founders.slice(0, rows).map((f, i) => (
          <div key={f.id} data-film={`row-${f.id}`} className={cn('flex items-center gap-4 px-5 py-4 transition-colors', i > 0 && 'border-t border-line-strong', selected === f.id && 'bg-surface/70')}>
            <span className="w-5 text-[13px] tabular-nums text-ink-subtle">{i + 1}</span>
            <Avatar src={f.photo} name={f.name} className="size-10 ring-0" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold">{f.name}</p>
              <p className="truncate text-[13px] text-ink-subtle">
                {f.role}, {f.startup} · {f.stage} · {f.city}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {f.ties.map((t) => (
                  <span key={t} className="inline-flex h-[22px] items-center gap-1 whitespace-nowrap rounded-md border border-line-strong px-1.5 text-[12px] font-medium">
                    <Check className="size-3 text-verified" /> {t}
                  </span>
                ))}
                <span className="inline-flex h-[22px] items-center whitespace-nowrap rounded-md bg-surface px-1.5 text-[12px] text-ink-muted">{f.whyNow}</span>
              </div>
            </div>
            <StatusBadge status={f.email} />
            <span className="w-9 text-right text-[13px] font-semibold tabular-nums">{f.score}</span>
            <div className="flex">
              {[ExternalLink, Link2, MoreHorizontal].map((Icon, k) => (
                <span key={k} className={cn('grid size-8 place-items-center border border-line-strong text-ink-muted', k === 0 && 'rounded-l-[10px]', k === 2 && 'rounded-r-[10px]', k > 0 && '-ml-px')}>
                  <Icon className="size-3.5" />
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/* Onboarding: your background --------------------------------------- */
export function FactsScreen({ shown = userFacts.length }: { shown?: number }) {
  return (
    <div className="min-h-[560px]">
      <PageHeader title="Your background" subtitle="What we read from your CV and answers. Check it before we rank anyone." actions={<span data-film="confirm" className={btnDark}>Confirm</span>} />
      <div className="mx-8 grid grid-cols-[1fr_300px] gap-5">
        <div data-film="facts-list" className="overflow-hidden rounded-2xl border border-line-strong">
          <AnimatePresence initial={false}>
            {userFacts.slice(0, shown).map((f, i) => (
              <motion.div
                key={f.value}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className={cn('flex items-start gap-3 px-4 py-3', i > 0 && 'border-t border-line-strong')}
              >
                <span className="mt-0.5 w-20 shrink-0 text-[12px] font-medium text-ink-subtle">{f.type}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-medium">{f.value}</p>
                  <p className="mt-0.5 flex items-center gap-1 truncate text-[12px] text-ink-muted">
                    <Quote className="size-3 shrink-0" /> {f.quote}
                  </p>
                </div>
                <Check className="mt-1 size-4 text-verified" />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
        <div className="space-y-3">
          <div className="rounded-2xl border border-line-strong p-4">
            <div className="flex items-center gap-2 text-[13px] font-medium">
              <FileText className="size-4" /> aarav-kumar-cv.pdf
            </div>
            <div className="mt-3 space-y-1.5">
              {[92, 70, 84, 55, 78, 64].map((w, i) => (
                <div key={i} className="h-2 rounded bg-surface" style={{ width: `${w}%` }} />
              ))}
            </div>
            <p className="mt-3 text-[12px] text-ink-muted">Found {shown} facts</p>
          </div>
          <div className="rounded-2xl bg-surface p-4 text-[13px]">
            <p className="font-medium">4 quick questions</p>
            <p className="mt-1 text-ink-muted">Hometown, what you do outside work, what you want next, and your best project link.</p>
          </div>
        </div>
      </div>
    </div>
  )
}

/* Composer with sources + draft review ------------------------------ */
export function ComposerScreen({ openSource = 1, review = true, flagged = false }: { openSource?: number | null; review?: boolean; flagged?: boolean }) {
  const priya = byId.f1
  return (
    <div className="grid h-full min-h-[560px] grid-cols-[1fr_300px]">
      <div className="border-r border-line-strong">
        <div className="flex items-center justify-between border-b border-line-strong px-6 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar src={priya.photo} name={priya.name} className="size-7 ring-0" />
            <div className="truncate text-[13px]">
              <span className="font-semibold">{draft.to}</span>
              <span className="text-ink-subtle"> · CTO, Lumen</span>
            </div>
            <StatusBadge status="verified" />
          </div>
          <div className="flex shrink-0 gap-2">
            <span data-film="rewrite" className={btnLight}>
              <RotateCw className="size-3.5" /> Rewrite
            </span>
            <span data-film="send" className={btnDark}>
              <Mail className="size-3.5" /> Send test to me
            </span>
          </div>
        </div>
        <div className="px-6 py-4">
          <p className="text-[12px] font-medium text-ink-subtle">Subject</p>
          <p className="mt-0.5 text-[15px] font-semibold">{draft.subject}</p>
          <div className="mt-4 space-y-2.5 text-[14.5px] leading-[1.65]">
            {draft.sentences.map((s, i) =>
              s.kind === 'sourced' ? (
                <div key={i} data-film={`source-${i}`} className="relative">
                  <span className="rounded-[4px] bg-verified-soft/70 px-0.5 underline decoration-verified/50 decoration-dotted underline-offset-4">{s.text}</span>
                  <AnimatePresence>
                    {openSource === i && (
                      <motion.div
                        initial={{ opacity: 0, y: 4, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4 }}
                        transition={{ duration: 0.25 }}
                        className="absolute left-4 top-full z-10 mt-2 w-[440px] rounded-xl border border-line-strong bg-canvas p-3 text-[12.5px] leading-snug shadow-float"
                      >
                        <p className="mb-2 font-semibold">Sources</p>
                        <p className="rounded-lg bg-surface px-2.5 py-2">{s.mine}</p>
                        <p className="mt-1.5 rounded-lg bg-surface px-2.5 py-2">{s.theirs}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <p key={i} className={cn(s.kind === 'ask' && 'font-medium')}>
                  {s.text}
                </p>
              ),
            )}
            {flagged && (
              <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} data-film="flagged">
                <span className="rounded-[4px] bg-invalid-soft px-0.5 underline decoration-invalid/60 decoration-wavy underline-offset-4">I loved your recent podcast.</span>
              </motion.p>
            )}
          </div>
          {flagged ? (
            <p className="mt-4 flex items-center gap-1.5 text-[13px] font-medium text-invalid">
              <CircleAlert className="size-4" /> No source for this line. Remove it or add a link.
            </p>
          ) : (
            <p className="mt-5 text-[12px] text-ink-subtle">82 words · Plain text · No tracking</p>
          )}
        </div>
      </div>
      <div className="space-y-3 bg-[#fcfcfc] p-4">
        {review && (
          <div data-film="review" className="rounded-xl border border-line-strong bg-canvas p-3.5">
            <p className="text-[13px] font-semibold">Draft review</p>
            <p className="mt-2 text-[13px]">
              <span className="rounded-md bg-risky-soft px-1.5 py-0.5 font-medium text-risky">Likely to read</span>
              <span className="mt-1.5 block text-ink-muted">Strong opener. Cut line 3, it repeats your headline.</span>
            </p>
          </div>
        )}
        <div data-film="checklist" className="rounded-xl border border-line-strong bg-canvas p-3.5">
          <p className="text-[13px] font-semibold">Checklist</p>
          <ul className="mt-2 space-y-1.5 text-[12.5px]">
            {[
              ['Under 120 words', true],
              ['Reason in the first line', true],
              ['One small ask', true],
              ['Something you share', true],
              ['Link to your work', true],
              ['Specific to Priya', !flagged],
            ].map(([label, ok]) => (
              <li key={label as string} className="flex items-center gap-2">
                {ok ? <Check className="size-3.5 text-verified" /> : <CircleAlert className="size-3.5 text-risky" />}
                <span className={ok ? '' : 'text-risky'}>{label as string}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl bg-surface p-3.5 text-[12.5px] text-ink-muted">Test emails go to your own inbox.</div>
      </div>
    </div>
  )
}

/* Pipeline ---------------------------------------------------------- */
export function PipelineScreen({ moved = false, drawer = false, intent = false }: { moved?: boolean; drawer?: boolean; intent?: boolean }) {
  const cols = pipeline.map((c) => ({ ...c, items: [...c.items] }))
  if (moved) {
    const card = cols[1].items.shift()
    if (card) cols[2].items.unshift({ ...card, next: 'Send your GitHub by Fri' })
  }
  return (
    <div className="relative h-full min-h-[560px]">
      <PageHeader title="Pipeline" subtitle="Who you wrote to, and what happens next." actions={<span className={btnLight}>This week</span>} />
      <div className="grid grid-cols-4 gap-3 px-8">
        {cols.map((c) => (
          <div key={c.stage} className="rounded-2xl bg-surface p-2.5">
            <div className="flex items-center justify-between px-1.5 pb-2 text-[13px] font-semibold">
              {c.stage}
              <span className="text-ink-subtle">{c.items.length}</span>
            </div>
            <div className="space-y-2">
              {c.items.map((it) => {
                const f = byId[it.id]
                return (
                  <motion.div layout key={it.id} data-film={`card-${f.first.toLowerCase()}`} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }} className="rounded-xl bg-canvas p-3 shadow-soft ring-1 ring-black/[0.04]">
                    <div className="flex items-center gap-2">
                      <Avatar src={f.photo} name={f.name} className="size-6 ring-0" />
                      <p className="truncate text-[13.5px] font-semibold">{f.name}</p>
                    </div>
                    <p className="mt-0.5 pl-8 text-[12px] text-ink-subtle">{f.startup}</p>
                    <p className="mt-2 flex items-center gap-1 text-[12px] font-medium text-ink-muted">
                      <Clock className="size-3" /> {it.next}
                    </p>
                  </motion.div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <AnimatePresence>
        {drawer && (
          <motion.div
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            data-film="reply-drawer"
            className="absolute right-4 top-4 w-[380px] rounded-2xl bg-canvas p-5 shadow-float ring-1 ring-black/5"
          >
            <div className="flex items-center gap-2.5">
              <Avatar src={byId.f2.photo} name={byId.f2.name} className="size-8 ring-0" />
              <div>
                <p className="text-[14px] font-semibold">Arjun Mehta replied</p>
                <p className="text-[12px] text-ink-subtle">Orbit · just now</p>
              </div>
            </div>
            <p className="mt-4 rounded-xl bg-surface p-3 text-[13.5px] leading-relaxed">
              Hey Aarav, thanks for the note. Can you send your GitHub? Happy to do a quick call next week.
            </p>
            <AnimatePresence>
              {intent && (
                <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4 space-y-2.5 text-[13px]">
                  <p className="flex items-center justify-between">
                    <span className="text-ink-muted">They want</span>
                    <span className="rounded-md bg-verified-soft px-1.5 py-0.5 font-medium text-verified">A call</span>
                  </p>
                  <p className="flex items-center justify-between">
                    <span className="text-ink-muted">Next step</span>
                    <span className="font-medium">Send GitHub and 2 time slots</span>
                  </p>
                  <p className="flex items-center justify-between">
                    <span className="text-ink-muted">Due</span>
                    <span className="font-medium">Fri 11 Dec</span>
                  </p>
                  <span data-film="reply-draft" className={cn(btnDark, 'mt-2 w-full justify-center')}>
                    Draft my reply
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/* Projects ---------------------------------------------------------- */
export function ProjectsScreen({ open = 0 }: { open?: number | null }) {
  const f = byId.f2
  return (
    <div className="min-h-[560px]">
      <PageHeader title="Projects" subtitle="Small things you could build for a startup before you write to them." actions={<span className={btnLight}>Orbit</span>} />
      <div className="mx-8 mb-4 flex items-center gap-3 rounded-xl bg-surface px-4 py-3">
        <Avatar src={f.photo} name={f.name} className="size-8 ring-0" />
        <p className="text-[13px]">
          <span className="font-semibold">Orbit</span>
          <span className="text-ink-muted">
            {' '}
            · {f.sector} · {f.stage} · Hiring a backend engineer
          </span>
        </p>
      </div>
      <div className="mx-8 grid grid-cols-3 gap-3">
        {projectIdeas.map((p, i) => (
          <div key={p.title} data-film={`project-${i}`} className={cn('rounded-2xl border p-4 transition-colors', open === i ? 'border-ink bg-canvas shadow-card' : 'border-line-strong')}>
            <div className="flex flex-wrap gap-1.5 text-[11.5px]">
              <span className="rounded-md bg-surface px-1.5 py-0.5">{p.kind}</span>
              <span className="rounded-md bg-surface px-1.5 py-0.5">{p.hours} hours</span>
            </div>
            <p className="mt-3 text-[14.5px] font-semibold leading-snug">{p.title}</p>
            <p className="mt-2 text-[13px] leading-relaxed text-ink-muted">{p.why}</p>
            <p className="mt-2 text-[11.5px] text-ink-subtle">{p.source}</p>
            <AnimatePresence>
              {open === i && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="overflow-hidden">
                  <p className="mt-3 rounded-lg bg-verified-soft px-2 py-1.5 text-[12px] font-medium text-verified">{p.fit}</p>
                  <span className={cn(btnDark, 'mt-3')}>Start this project</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>
    </div>
  )
}

/* Small cards used in marketing sections ---------------------------- */
export function ReplyToast({ id = 'f1' }: { id?: string }) {
  const f = byId[id]
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-canvas px-3.5 py-3 shadow-float ring-1 ring-black/5">
      <Avatar src={f.photo} name={f.name} className="size-8 ring-0" />
      <div className="text-[13px] leading-tight">
        <p className="font-semibold">{f.first} replied</p>
        <p className="text-ink-subtle">{f.startup} · just now</p>
      </div>
      <span className="ml-2 inline-flex items-center gap-1 rounded-md bg-verified-soft px-1.5 py-0.5 text-[11px] font-medium text-verified">
        <span className="size-1.5 rounded-full bg-verified" /> Replied
      </span>
    </div>
  )
}
