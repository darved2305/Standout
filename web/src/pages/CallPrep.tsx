import { useEffect, useState } from 'react'
import { ArrowLeft, Check, Copy, Loader2, Minus, RefreshCw } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { Button } from '@/components/ui/Button'
import { CompanyLogo } from '@/components/startups/CompanyLogo'
import { useOutreach } from '@/lib/outreach/data'
import { answerPractice, briefAsNotes, buildBrief, QUESTIONS_PER_CALL, startPractice, useCallPrep, type Brief, type Session } from '@/lib/outreach/call'
import { ago } from '@/lib/startups/match'
import NotFound from '@/pages/NotFound'

const heading = 'text-sm font-semibold'
const card = 'rounded-2xl border border-line-strong bg-canvas p-5'

function BriefView({ brief }: { brief: Brief }) {
  return (
    <div className="space-y-4">
      <section className={card}>
        <h2 className={heading}>Who you are talking to</h2>
        <ul className="mt-3 space-y-3 text-[13px]">
          {brief.who.map((item) => <li key={item.fact}><p>{item.fact}</p><p className="mt-0.5 text-xs text-ink-subtle">“{item.quote}”</p></li>)}
        </ul>
        {brief.company && <p className="mt-4 border-t border-line pt-4 text-[13px] text-ink-muted">{brief.company}</p>}
      </section>
      <section className={card}>
        <h2 className={heading}>What they want to learn about you</h2>
        <ul className="mt-3 space-y-3 text-[13px]">
          {brief.they_want.map((item) => <li key={item.point}><p>{item.point}</p><p className="mt-0.5 text-ink-muted">They may ask: {item.ask}</p></li>)}
        </ul>
      </section>
      <section className={card}>
        <h2 className={heading}>Your best stories, from your resume</h2>
        <ul className="mt-3 space-y-3 text-[13px]">
          {brief.stories.map((story) => <li key={story.line}><p className="font-medium">{story.entry}</p><p className="mt-0.5 text-ink-muted">“{story.line}”</p><p className="mt-1">{story.angle}</p></li>)}
        </ul>
      </section>
      <div className="grid gap-4 sm:grid-cols-2">
        <section className={card}>
          <h2 className={heading}>Ask them</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-4 text-[13px]">{brief.questions.map((item) => <li key={item.question}>{item.question}</li>)}</ol>
        </section>
        <section className={card}>
          <h2 className={heading}>Avoid</h2>
          <ul className="mt-3 list-disc space-y-2 pl-4 text-[13px]">{brief.avoid.map((item) => <li key={item}>{item}</li>)}</ul>
        </section>
      </div>
      {brief.notes.length > 0 && <p className="text-xs text-ink-subtle">{brief.notes.join(' ')}</p>}
    </div>
  )
}

function PracticeView({ session, outreachId, onChange }: { session: Session | null; outreachId: string; onChange: (session: Session) => void }) {
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const run = async (task: () => Promise<{ session: Session }>) => {
    setBusy(true); setProblem(null)
    try { onChange((await task()).session); setAnswer('') } catch (failure) { setProblem((failure as Error).message) } finally { setBusy(false) }
  }
  if (!session || session.status === 'done') {
    return (
      <div className="space-y-4">
        {session?.summary && (
          <section className={card} aria-label="How the last call went">
            <h2 className={heading}>How your last practice call went</h2>
            <p className="mt-3 text-[13px]"><span className="font-medium">Went well: </span>{session.summary.went_well}</p>
            <p className="mt-2 text-[13px]"><span className="font-medium">Work on: </span>{session.summary.fix}</p>
          </section>
        )}
        <div className={`${card} text-center`}>
          <p className="font-medium">{session ? 'Practise again' : 'Practise the call'}</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-ink-muted">The founder asks you {QUESTIONS_PER_CALL} questions, one at a time, in the way they write. You get short feedback after each answer.</p>
          <Button className="mt-4" onClick={() => void run(() => startPractice(outreachId))} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />} Start the call</Button>
          {problem && <p role="alert" className="mt-3 text-sm text-invalid">{problem}</p>}
        </div>
      </div>
    )
  }
  const open = session.turns.at(-1)
  return (
    <div className="space-y-4">
      {session.turns.map((turn, index) => (
        <section key={index} className={card}>
          <p className="text-xs text-ink-subtle">Question {index + 1} of {QUESTIONS_PER_CALL}</p>
          <p className="mt-1 text-[15px] font-medium">{turn.question}</p>
          {turn.answer && <p className="mt-3 rounded-lg bg-surface p-3 text-[13px]">{turn.answer}</p>}
          {turn.feedback && (
            <ul className="mt-3 space-y-1 text-[13px]">
              <li className="flex gap-1.5">{turn.feedback.answered === 'yes' ? <Check className="mt-0.5 size-3.5 shrink-0 text-verified" aria-hidden /> : <Minus className="mt-0.5 size-3.5 shrink-0 text-ink-subtle" aria-hidden />}{{ yes: 'You answered the question.', partly: 'You answered part of it.', no: 'You didn’t answer the question.' }[turn.feedback.answered]}</li>
              {turn.feedback.example && <li className="text-ink-muted">Your example: {turn.feedback.example}</li>}
              {turn.feedback.suggest && <li className="text-ink-muted">You could use: {turn.feedback.suggest}</li>}
              <li className="text-ink-muted">Tighten: {turn.feedback.tighten}</li>
            </ul>
          )}
        </section>
      ))}
      {open && !open.answer && (
        <form className={card} onSubmit={(event) => { event.preventDefault(); void run(() => answerPractice(session.id, answer)) }}>
          <label htmlFor="answer" className={heading}>Your answer</label>
          <textarea id="answer" value={answer} onChange={(event) => setAnswer(event.target.value)} rows={5} maxLength={2500} required minLength={8}
            className="mt-2 w-full resize-y rounded-lg border border-line-strong bg-canvas p-3 text-sm outline-none focus:border-ink focus:ring-2 focus:ring-ink/10" />
          {problem && <p role="alert" className="mt-2 text-sm text-invalid">{problem}</p>}
          <Button type="submit" className="mt-3" disabled={busy || answer.trim().length < 8}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />} Send answer</Button>
        </form>
      )}
    </div>
  )
}

export default function CallPrep() {
  const { id = '' } = useParams()
  const { rows } = useOutreach()
  const row = rows?.find((r) => r.id === id)
  const { state, set } = useCallPrep(id)
  const [tab, setTab] = useState<'brief' | 'practice'>('brief')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  useEffect(() => { document.title = 'Call prep | Standout' }, [])

  if (rows && !row) return <NotFound />
  if (!row || !state) return <main className="mx-auto max-w-3xl px-5 pt-14"><div className="h-64 animate-pulse rounded-2xl border border-line-strong bg-canvas" /></main>
  const ready = ['replied', 'call'].includes(row.stage)
  const founder = row.startup_founders?.full_name ?? 'the founder'
  const company = row.startups?.name ?? ''

  async function make(refresh: boolean) {
    setBusy(true); setProblem(null)
    try { const result = await buildBrief(id, refresh); set((previous) => previous && { ...previous, brief: result }) }
    catch (failure) { setProblem((failure as Error).message) } finally { setBusy(false) }
  }
  async function copy() {
    if (!state?.brief) return
    await navigator.clipboard.writeText(briefAsNotes(state.brief.brief, { founder, company }))
    setCopied(true); setTimeout(() => setCopied(false), 1600)
  }

  return (
    <main className="mx-auto max-w-3xl px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
      <Link to={`/app/outreach/${id}`} className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> Back to the email</Link>
      <div className="mt-5 flex items-center gap-3">
        <CompanyLogo name={company || '?'} src={row.startups?.logo_url ?? null} />
        <div className="min-w-0">
          <h1 className="display truncate text-3xl leading-tight sm:text-4xl">Call with {founder}</h1>
          <p className="text-sm text-ink-muted">{[row.startup_founders?.title, company].filter(Boolean).join(' · ')}{state.practised > 0 && ` · Practised ${state.practised} ${state.practised === 1 ? 'time' : 'times'}`}</p>
        </div>
      </div>

      {!ready ? (
        <div className={`${card} mt-8 text-center`}>
          <p className="font-medium">Call prep opens once they reply</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-ink-muted">Paste their reply on the email page and set the stage to Replied. The brief uses what they wrote.</p>
          <Link to={`/app/outreach/${id}`} className="mt-4 inline-block text-sm font-medium underline">Go to the email</Link>
        </div>
      ) : (
        <>
          <div role="tablist" className="mt-8 inline-flex rounded-lg bg-surface p-1 text-sm">
            {(['brief', 'practice'] as const).map((name) => (
              <button key={name} role="tab" aria-selected={tab === name} onClick={() => setTab(name)} className={`rounded-md px-4 py-1.5 font-medium ${tab === name ? 'bg-canvas shadow-soft' : 'text-ink-muted'}`}>{name === 'brief' ? 'Brief' : 'Practice'}</button>
            ))}
          </div>
          <div className="mt-5">
            {tab === 'brief' ? (
              state.brief ? (
                <>
                  <div className="mb-4 flex flex-wrap items-center gap-3 text-xs text-ink-muted">
                    <span>Made {ago(state.brief.generated_at)} from their reply, their page and your resume.</span>
                    <Button size="sm" variant="secondary" onClick={() => void copy()}>{copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />} {copied ? 'Copied' : 'Copy as notes'}</Button>
                    <Button size="sm" variant="secondary" onClick={() => void make(true)} disabled={busy}>{busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <RefreshCw className="size-3.5" aria-hidden />} Make it again</Button>
                  </div>
                  {problem && <p role="alert" className="mb-3 text-sm text-invalid">{problem}</p>}
                  <BriefView brief={state.brief.brief} />
                </>
              ) : (
                <div className={`${card} text-center`}>
                  <p className="font-medium">Build your brief</p>
                  <p className="mx-auto mt-1 max-w-sm text-sm text-ink-muted">Every line comes from their page, their reply or your resume. It can take up to a minute.</p>
                  <Button className="mt-4" onClick={() => void make(false)} disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" aria-hidden />} {busy ? 'Reading…' : 'Build the brief'}</Button>
                  {problem && <p role="alert" className="mt-3 text-sm text-invalid">{problem}</p>}
                </div>
              )
            ) : (
              <PracticeView session={state.session} outreachId={id} onChange={(session) => set((previous) => previous && { ...previous, session, practised: previous.practised + (session.status === 'done' && previous.session?.id !== session.id ? 1 : session.status === 'done' && previous.session?.status !== 'done' ? 1 : 0) })} />
            )}
          </div>
        </>
      )}
    </main>
  )
}
