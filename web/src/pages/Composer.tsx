import { useEffect, useState } from 'react'
import { ArrowLeft, Check, Copy, Loader2, RefreshCw, Send, ShieldCheck, Trash2 } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/Pill'
import { CompanyLogo } from '@/components/startups/CompanyLogo'
import { ContactNotice } from '@/components/outreach/ContactNotice'
import { AddProfileLink } from '@/components/profile/AddProfileLink'
import { analyseReply, ApiError, deleteOutreach, draftEmail, sendTest, stages, statusCopy, updateOutreach, useOutreach, type Outreach, type Stage } from '@/lib/outreach/data'
import { useAuth } from '@/lib/auth/AuthProvider'
import { EmailCheck } from '@/components/outreach/EmailCheck'
import { blockersOf } from '@shared/outreach/lint.ts'
import { contactBlocked, useContactStates } from '@/lib/outreach/contact'
import NotFound from '@/pages/NotFound'

const words = (text: string) => (text.match(/[\p{L}\p{N}'’+#.-]+/gu) ?? []).length

export default function Composer() {
  const { id } = useParams()
  const { rows, error, reload } = useOutreach()
  useEffect(() => { document.title = 'Email | Standout' }, [])
  if (error) return <main className="mx-auto max-w-4xl px-5 pt-14 sm:px-8"><div role="alert" className="rounded-2xl border border-line-strong bg-canvas p-6 text-sm"><p className="font-medium">We couldn’t load this email.</p><Button className="mt-4" size="sm" onClick={reload}>Try again</Button></div></main>
  if (!rows) return <main className="mx-auto max-w-5xl px-5 pt-14 sm:px-8"><div className="h-96 animate-pulse rounded-2xl border border-line-strong bg-canvas" /></main>
  const row = rows.find((r) => r.id === id)
  if (!row) return <NotFound />
  return <Editor key={row.id} row={row} />
}

function Editor({ row }: { row: Outreach }) {
  const { session } = useAuth()
  const navigate = useNavigate()
  const locked = row.stage !== 'draft'
  const [subject, setSubject] = useState(row.subject)
  const [body, setBody] = useState(row.body)
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')
  const [busy, setBusy] = useState<'send' | 'redo' | 'delete' | null>(null)
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error' | 'confirm'; text: string } | null>(null)
  const [confirming, setConfirming] = useState<'redo' | 'delete' | null>(null)
  const [tone, setTone] = useState<'neutral' | 'warm' | 'crisp'>('neutral')
  const [saved, setSaved] = useState({ subject: row.subject, body: row.body })
  const [seen, setSeen] = useState({ subject: row.subject, body: row.body })
  const dirty = subject !== saved.subject || body !== saved.body
  // The saved copy changed elsewhere (another tab, a rewrite): take it unless the student has typed something different.
  if (row.subject !== seen.subject || row.body !== seen.body) {
    setSeen({ subject: row.subject, body: row.body })
    if (!dirty) { setSubject(row.subject); setBody(row.body); setSaved({ subject: row.subject, body: row.body }) }
  }

  // Save a second after the student stops typing.
  useEffect(() => {
    if (locked || (subject === saved.subject && body === saved.body)) return
    if (subject.includes('\n') || subject.length > 200 || body.length > 4000) return
    const timer = setTimeout(() => {
      setSaving('saving')
      updateOutreach(row.id, { subject, body }).then(() => { setSaved({ subject, body }); setSaving('saved') }, () => setSaving('failed'))
    }, 900)
    return () => clearTimeout(timer)
  }, [subject, body, saved, locked, row.id])

  const mainBody = body.split(/\n--\s*\n/)[0]
  const count = words(mainBody)
  const founder = row.startup_founders?.full_name ?? 'the founder'
  const tooLong = count > 140
  const status = row.to_status
  const blockers = blockersOf({ subject, body })
  const gate = useContactStates([row.founder_id])[row.founder_id]
  const blocked = contactBlocked(gate)

  async function regenerate() {
    setConfirming(null); setBusy('redo'); setNotice(null)
    try { const result = await draftEmail({ founder_id: row.founder_id, job_id: row.job_id, tone, regenerate: true }); setSubject(result.outreach.subject); setBody(result.outreach.body); setSaved({ subject: result.outreach.subject, body: result.outreach.body }) }
    catch (failure) { setNotice({ kind: 'error', text: (failure as Error).message }) }
    finally { setBusy(null) }
  }

  async function send(confirm = false) {
    setBusy('send'); setNotice(null)
    try {
      if (dirty) { await updateOutreach(row.id, { subject, body }); setSaved({ subject, body }) }
      const result = await sendTest(row.id, confirm)
      setNotice({ kind: 'ok', text: `Sent to ${result.sent_to}. Nothing went to ${founder}.` })
    } catch (failure) {
      const error = failure as ApiError
      setNotice({ kind: error.code === 'confirm_risky' ? 'confirm' : 'error', text: error.message })
    } finally { setBusy(null) }
  }

  async function remove() {
    setConfirming(null); setBusy('delete')
    try { await deleteOutreach(row.id); navigate('/app/pipeline', { replace: true }) } catch { setNotice({ kind: 'error', text: 'We couldn’t delete it. Try again.' }); setBusy(null) }
  }

  return (
    <main className="mx-auto max-w-5xl px-5 pb-20 pt-8 sm:px-8 sm:pt-12">
      <Link to={row.startups ? `/app/startups/${row.startups.slug}` : '/app'} className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden /> {row.startups?.name ?? 'Back'}</Link>
      <header className="mt-5 flex items-center gap-3">
        <CompanyLogo name={row.startups?.name ?? '?'} src={row.startups?.logo_url ?? null} />
        <div className="min-w-0">
          <h1 className="display truncate text-2xl sm:text-3xl">Email to {founder}</h1>
          <p className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
            {row.startup_founders?.title ? `${row.startup_founders.title}, ` : ''}{row.startups?.name}
            {status && <StatusBadge status={status} />}
          </p>
        </div>
      </header>

      <div className="mt-5 flex items-start gap-2 rounded-xl border border-line-strong bg-canvas p-3 text-[13px] text-ink-muted">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-verified" aria-hidden />
        <p>For this assignment, <strong className="text-ink">sending goes only to you</strong> ({session?.user.email}). The founder’s address is shown in the subject and never used.</p>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-label="Email">
          <label className="text-sm font-medium" htmlFor="subject">Subject</label>
          <input id="subject" value={subject} maxLength={200} disabled={locked} onChange={(event) => setSubject(event.target.value.replace(/[\r\n]+/g, ' '))}
            className="mt-1.5 h-10 w-full rounded-[10px] border border-line-strong bg-canvas px-3 text-sm shadow-soft outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 disabled:bg-surface" />
          <label className="mt-4 block text-sm font-medium" htmlFor="body">Message</label>
          <textarea id="body" value={body} maxLength={4000} disabled={locked} onChange={(event) => setBody(event.target.value)} rows={14}
            className="mt-1.5 w-full resize-y rounded-[10px] border border-line-strong bg-canvas p-3 text-sm leading-relaxed shadow-soft outline-none focus:border-ink focus:ring-2 focus:ring-ink/10 disabled:bg-surface" />
          <div className="mt-1.5 flex items-center justify-between text-xs text-ink-muted">
            <span className={tooLong ? 'font-medium text-risky' : ''}>{count} words{tooLong ? ' · shorter emails get more replies' : ''}</span>
            <span aria-live="polite">{locked ? 'Sent emails can’t be edited' : saving === 'saving' || dirty ? 'Saving…' : saving === 'saved' ? 'Saved' : saving === 'failed' ? 'Couldn’t save. Keep this page open and try again.' : ''}</span>
          </div>

          {notice && (
            <div role={notice.kind === 'error' ? 'alert' : 'status'} className={`mt-4 rounded-xl border p-3 text-sm ${notice.kind === 'ok' ? 'border-verified/30 bg-verified-soft text-verified' : notice.kind === 'confirm' ? 'border-risky/30 bg-risky-soft' : 'border-invalid/30 bg-invalid-soft text-invalid'}`}>
              {notice.text}
              {notice.kind === 'confirm' && <div className="mt-2"><Button size="sm" onClick={() => void send(true)} disabled={busy !== null}>Send the test anyway</Button></div>}
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-2">
            {blocked ? <ContactNotice state={gate} company={row.startups?.name} className="max-w-md flex-1" /> : (
              <Button size="lg" onClick={() => void send(false)} disabled={busy !== null || blockers.length > 0} aria-describedby={blockers.length > 0 ? 'send-blocked' : undefined}>
                {busy === 'send' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Send className="size-4" aria-hidden />} {locked ? 'Send another test to me' : 'Send a test to me'}
              </Button>
            )}
            {!locked && !blocked && (
              <>
                <select aria-label="Tone" value={tone} onChange={(event) => setTone(event.target.value as typeof tone)} className="h-11 rounded-lg border border-line-strong bg-canvas px-3 text-sm shadow-soft">
                  <option value="neutral">Neutral</option><option value="warm">Warm</option><option value="crisp">Crisp</option>
                </select>
                <Button variant="secondary" size="lg" onClick={() => confirming === 'redo' ? void regenerate() : setConfirming('redo')} onBlur={() => setConfirming(null)} disabled={busy !== null}>
                  {busy === 'redo' ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RefreshCw className="size-4" aria-hidden />} {confirming === 'redo' ? 'Replace my edits?' : 'Write it again'}
                </Button>
                <AddProfileLink body={body} onChange={setBody} />
              </>
            )}
            <Button variant="ghost" size="lg" onClick={() => confirming === 'delete' ? void remove() : setConfirming('delete')} onBlur={() => setConfirming(null)} disabled={busy !== null} className="ml-auto text-invalid"><Trash2 className="size-4" aria-hidden /> {confirming === 'delete' ? 'Delete for good?' : 'Delete'}</Button>
          </div>
          {blockers.length > 0 && <p id="send-blocked" className="mt-3 text-xs text-invalid">Can’t send yet. {blockers.join(' ')}</p>}
          {!blocked && <ContactNotice state={gate} className="mt-3" />}
          {status && status !== 'verified' && status !== 'likely' && <p className="mt-3 text-xs text-ink-muted">{statusCopy[status].note}</p>}
        </section>

        <aside className="space-y-4" aria-label="Details">
          <EmailCheck row={row} subject={subject} body={body} locked={locked} onBody={setBody} />
          <div className="rounded-2xl border border-line-strong bg-canvas p-4">
            <h2 className="text-sm font-semibold">What this email rests on</h2>
            <p className="mt-1 text-xs text-ink-muted">{row.drafted_by === 'model' ? 'Written from these facts only.' : 'Built from these facts without a model.'}</p>
            <ul className="mt-3 space-y-2.5">
              {row.facts.length === 0 && <li className="text-sm text-ink-muted">No personal facts yet. Add a line in your own words.</li>}
              {row.facts.map((fact) => (
                <li key={fact.id} className="flex gap-2 text-[13px]"><Check className="mt-0.5 size-3.5 shrink-0 text-verified" aria-hidden /><span>{fact.text}<span className="mt-0.5 block text-[11px] text-ink-subtle">{fact.source}</span></span></li>
              ))}
            </ul>
          </div>
          {locked && <Tracker row={row} />}
          {locked && <p className="text-xs text-ink-muted">Test sent {row.test_send_count > 1 ? `${row.test_send_count} times` : 'once'}, last {row.test_sent_at ? new Date(row.test_sent_at).toLocaleString() : ''}.</p>}
        </aside>
      </div>
    </main>
  )
}

const intentTone: Record<string, string> = { meeting: 'bg-verified-soft text-verified', interested: 'bg-verified-soft text-verified', question: 'bg-likely-soft text-likely', referral: 'bg-likely-soft text-likely', not_now: 'bg-risky-soft text-risky', decline: 'bg-invalid-soft text-invalid', auto_reply: 'bg-surface text-ink-muted', unclear: 'bg-surface text-ink-muted' }
const intentName: Record<string, string> = { meeting: 'Wants to talk', interested: 'Interested', question: 'Asked you something', referral: 'Pointed you to someone', not_now: 'Not right now', decline: 'Said no', auto_reply: 'Automatic reply', unclear: 'Unclear' }

function Tracker({ row }: { row: Outreach }) {
  const [reply, setReply] = useState(row.reply_text ?? '')
  const [action, setAction] = useState(row.next_action ?? '')
  const [due, setDue] = useState(row.next_action_due ?? '')
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')
  const [reading, setReading] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [suggestion, setSuggestion] = useState(row.reply_suggestion ?? '')
  const finished = row.stage === 'won' || row.stage === 'closed'

  async function save(patch: Parameters<typeof updateOutreach>[1]) {
    setState('saving')
    try { await updateOutreach(row.id, patch); setState('saved') } catch { setState('failed') }
  }
  async function read() {
    setReading(true); setProblem(null)
    try {
      const result = await analyseReply(row.id, reply)
      setAction(result.outreach.next_action ?? ''); setDue(result.outreach.next_action_due ?? ''); setSuggestion(result.outreach.reply_suggestion ?? '')
    } catch (failure) { setProblem((failure as Error).message) } finally { setReading(false) }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(suggestion); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { setProblem('Copy didn’t work. Select the text and copy it.') }
  }

  return (
    <div className="rounded-2xl border border-line-strong bg-canvas p-4">
      <h2 className="text-sm font-semibold">What happened next</h2>
      {['replied', 'call'].includes(row.stage) && <Link to={`/app/outreach/${row.id}/call`} className="mt-3 flex h-9 items-center justify-center rounded-lg bg-ink text-sm font-medium text-white">Prepare for the call</Link>}
      <label className="mt-3 block text-xs font-medium" htmlFor="stage">Stage</label>
      <select id="stage" value={row.stage} onChange={(event) => void save({ stage: event.target.value as Stage })} className="mt-1 h-9 w-full rounded-lg border border-line-strong bg-canvas px-2 text-sm">
        {stages.filter((s) => s.id !== 'draft').map((s) => <option key={s.id} value={s.id}>{s.label}: {s.hint}</option>)}
      </select>

      <label className="mt-3 block text-xs font-medium" htmlFor="reply">Their reply</label>
      <textarea id="reply" value={reply} maxLength={8000} rows={4} onChange={(event) => setReply(event.target.value)} placeholder="Paste what they wrote" className="mt-1 w-full rounded-lg border border-line-strong p-2 text-sm" />
      <Button size="sm" className="mt-2 w-full" onClick={() => void read()} disabled={reading || finished || reply.trim().length < 3}>
        {reading ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null} Read this reply
      </Button>
      {problem && <p role="alert" className="mt-2 text-xs text-invalid">{problem}</p>}
      {row.reply_intent && (
        <div className="mt-3 rounded-lg bg-surface p-2.5 text-xs">
          <span className={`inline-block rounded-md px-1.5 py-0.5 font-medium ${intentTone[row.reply_intent] ?? ''}`}>{intentName[row.reply_intent] ?? row.reply_intent}</span>
          {suggestion && (
            <>
              <label className="mt-2 block font-medium" htmlFor="suggestion">A reply you could send</label>
              <textarea id="suggestion" value={suggestion} onChange={(event) => setSuggestion(event.target.value)} rows={5} maxLength={900} className="mt-1 w-full rounded-md border border-line-strong bg-canvas p-2 text-[13px]" />
              <button type="button" onClick={() => void copy()} className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium hover:underline"><Copy className="size-3" aria-hidden /> {copied ? 'Copied' : 'Copy'}</button>
              <p className="mt-1 text-ink-subtle">This tool never sends to founders. Copy it into your own email.</p>
            </>
          )}
        </div>
      )}

      <label className="mt-3 block text-xs font-medium" htmlFor="next">Next step</label>
      <input id="next" value={action} maxLength={300} onChange={(event) => setAction(event.target.value)} onBlur={() => action !== (row.next_action ?? '') && void save({ next_action: action || null })} placeholder="e.g. Reply with two times" className="mt-1 h-9 w-full rounded-lg border border-line-strong px-2 text-sm" />
      <label className="mt-3 block text-xs font-medium" htmlFor="due">Due</label>
      <input id="due" type="date" value={due} onChange={(event) => { setDue(event.target.value); void save({ next_action_due: event.target.value || null }) }} className="mt-1 h-9 w-full rounded-lg border border-line-strong px-2 text-sm" />
      <p className="mt-2 h-4 text-xs text-ink-muted" aria-live="polite">{state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : state === 'failed' ? 'Couldn’t save. Try again.' : ''}</p>
    </div>
  )
}
