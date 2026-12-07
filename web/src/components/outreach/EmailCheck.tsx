import { useState } from 'react'
import { Check as Tick, Eye, Loader2, WandSparkles, X } from 'lucide-react'
import { applyFix, draftHash, type Check } from '@shared/outreach/lint.ts'
import { swapLine, type SavedCheck } from '@shared/outreach/read.ts'
import { Button } from '@/components/ui/Button'
import { runEmailCheck, useLint } from '@/lib/outreach/check'
import type { Outreach } from '@/lib/outreach/data'

type Props = { row: Outreach; subject: string; body: string; locked: boolean; onBody: (body: string) => void }
type Run = { state: 'idle' | 'running' | 'unavailable' } | { state: 'failed'; message: string }

const replyTone = { yes: 'bg-verified-soft text-verified', maybe: 'bg-risky-soft text-risky', no: 'bg-invalid-soft text-invalid' }
const replyName = { yes: 'Yes', maybe: 'Maybe', no: 'No' }

function Row({ check, body, locked, onBody }: { check: Check; body: string; locked: boolean; onBody: (body: string) => void }) {
  const next = check.fix && !locked ? applyFix(body, check.fix) : null
  return (
    <li className="flex gap-2 text-[13px]">
      {check.ok ? <Tick className="mt-0.5 size-3.5 shrink-0 text-verified" aria-label="Passes" /> : <X className="mt-0.5 size-3.5 shrink-0 text-risky" aria-label="Needs work" />}
      <span className="min-w-0">
        <span className="font-medium">{check.label}</span>
        <span className="block text-ink-muted">{check.note}</span>
        {check.fix && next !== null && (
          <button type="button" onClick={() => onBody(next)} className="mt-0.5 inline-flex items-center gap-1 text-[12px] font-medium hover:underline">
            <WandSparkles className="size-3" aria-hidden /> {check.fix.label}
          </button>
        )}
      </span>
    </li>
  )
}

export function EmailCheck({ row, subject, body, locked, onBody }: Props) {
  const draft = { subject, body }
  const lint = useLint(row, draft)
  const [saved, setSaved] = useState<SavedCheck | null>(row.email_check)
  const [baseline, setBaseline] = useState(() => ({ passed: row.email_check?.passed ?? lint.passed, saved: row.email_check !== null }))
  const [run, setRun] = useState<Run>({ state: 'idle' })
  const [used, setUsed] = useState(false)
  const first = row.startup_founders?.full_name.split(' ')[0] ?? 'the founder'
  const failing = lint.checks.filter((check) => !check.ok)
  const passing = lint.checks.filter((check) => check.ok)
  const change = lint.passed - baseline.passed
  const empty = !subject.trim() || body.trim().length < 20
  const read = saved?.read ?? null
  const stale = saved !== null && saved.hash !== draftHash(draft)
  const swapped = read ? swapLine(body, read) : null

  async function ask() {
    setRun({ state: 'running' }); setUsed(false)
    try {
      const result = await runEmailCheck(row.id, draft)
      setSaved(result.check); setBaseline({ passed: result.check.passed, saved: true })
      setRun({ state: result.status === 'ok' ? 'idle' : 'unavailable' })
    } catch (failure) { setRun({ state: 'failed', message: (failure as Error).message }) }
  }

  return (
    <section className="rounded-2xl border border-line-strong bg-canvas p-4" aria-labelledby="check-title">
      <h2 id="check-title" className="text-sm font-semibold">Email check</h2>
      <p className="mt-1 flex items-baseline justify-between gap-2 text-xs text-ink-muted" aria-live="polite">
        <span><strong className="text-base font-semibold text-ink">{lint.passed} of {lint.total}</strong> checks pass</span>
        <span>{change === 0 ? '' : `${change > 0 ? '+' : '−'}${Math.abs(change)} since ${baseline.saved ? 'your last check' : 'you opened this'}`}</span>
      </p>
      <div className="mt-2 flex gap-1" role="img" aria-label={`${lint.passed} of ${lint.total} checks pass`}>
        {lint.checks.map((check) => <span key={check.id} className={`h-1.5 flex-1 rounded-full ${check.ok ? 'bg-verified' : 'bg-line-strong'}`} />)}
      </div>

      {failing.length > 0 && <ul className="mt-3 space-y-2.5" aria-label="Needs work">{failing.map((check) => <Row key={check.id} check={check} body={body} locked={locked} onBody={onBody} />)}</ul>}
      {failing.length === 0 && <p className="mt-3 text-[13px] text-ink-muted">Every check passes.</p>}
      {passing.length > 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer rounded text-[12px] font-medium text-ink-muted hover:text-ink">{passing.length} passing</summary>
          <ul className="mt-2.5 space-y-2.5">{passing.map((check) => <Row key={check.id} check={check} body={body} locked={locked} onBody={onBody} />)}</ul>
        </details>
      )}

      <div className="mt-4 border-t border-line pt-4">
        <h3 className="text-sm font-semibold">How {first} would read it</h3>
        <p className="mt-1 text-xs text-ink-muted">A model reads your email as {first}, using their public profile and the company page.</p>
        <Button size="sm" variant="secondary" className="mt-2.5 w-full" onClick={() => void ask()} disabled={run.state === 'running' || empty} aria-describedby={empty ? 'check-empty' : undefined}>
          {run.state === 'running' ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
          {run.state === 'running' ? 'Reading…' : read || saved ? 'Read it again' : `See how ${first} would read it`}
        </Button>
        {empty && <p id="check-empty" className="mt-1.5 text-xs text-ink-muted">Write a subject and a message first.</p>}

        {run.state === 'running' && <div className="mt-3 space-y-2" aria-hidden><div className="h-3 w-5/6 animate-pulse rounded bg-surface-2" /><div className="h-3 w-2/3 animate-pulse rounded bg-surface-2" /><div className="h-12 animate-pulse rounded bg-surface" /></div>}
        {run.state === 'failed' && <p role="alert" className="mt-2 text-xs text-invalid">{run.message}</p>}
        {run.state === 'unavailable' && <p role="status" className="mt-2 text-xs text-ink-muted">We couldn’t get a read we trust for this version, so you only have the checks above. Try again in a moment.</p>}

        {read && run.state !== 'running' && (
          <div className="mt-3 space-y-3 text-[13px]">
            {stale && <p className="rounded-md bg-surface p-2 text-xs text-ink-muted">This read is of an earlier version of your email.</p>}
            <div>
              <h4 className="text-xs font-medium text-ink-muted">First thing {first} would notice</h4>
              <p className="mt-0.5">{read.notice}</p>
            </div>
            {read.unclear.length > 0 && (
              <div>
                <h4 className="text-xs font-medium text-ink-muted">What is unclear</h4>
                <ul className="mt-0.5 list-disc space-y-0.5 pl-4">{read.unclear.map((item) => <li key={item}>{item}</li>)}</ul>
              </div>
            )}
            <div>
              <h4 className="text-xs font-medium text-ink-muted">Would {first} reply?</h4>
              <p className="mt-0.5"><span className={`mr-1.5 inline-block rounded-md px-1.5 py-0.5 text-xs font-medium ${replyTone[read.reply]}`}>{replyName[read.reply]}</span>{read.reason}</p>
            </div>
            <div className="rounded-lg bg-surface p-2.5">
              <h4 className="text-xs font-medium text-ink-muted">Your weakest line</h4>
              <p className="mt-0.5 text-ink-muted line-through decoration-ink-faint">{read.weakest}</p>
              <h4 className="mt-2 text-xs font-medium text-ink-muted">A stronger version</h4>
              <p className="mt-0.5">{read.stronger}</p>
              {!locked && (
                <Button size="sm" variant="secondary" className="mt-2" disabled={swapped === null || used} onClick={() => { if (swapped !== null) { onBody(swapped); setUsed(true) } }}>
                  {used ? 'Used' : swapped === null ? 'That line has changed' : 'Use this line'}
                </Button>
              )}
            </div>
            <p className="text-[11px] text-ink-subtle">Checked {new Date(saved?.at ?? 0).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}. A model can be wrong. Nothing changes in your email unless you choose it.</p>
          </div>
        )}
      </div>
    </section>
  )
}
