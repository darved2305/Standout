import { useEffect, useRef, useState, type DragEvent } from 'react'
import { AlertTriangle, Check, ClipboardPaste, FileText, Loader2, RotateCcw, Upload } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { cn } from '@/lib/cn'
import { ExtractError, ParseError, parseResumeFile, parseResumeText, type ParsedDocument, type Stage } from '@/lib/resume/api'

const ACCEPT = '.pdf,.docx,.png,.jpg,.jpeg,.webp,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/png,image/jpeg,image/webp,text/plain'

type Status =
  | { kind: 'idle' }
  | { kind: 'working'; stage: Stage; detail?: string; name: string; started: number }
  | { kind: 'done'; document: ParsedDocument }
  | { kind: 'error'; message: string }

const stageOrder: Stage[] = ['reading', 'uploading', 'parsing']
const stageLabel: Record<Stage, string> = {
  reading: 'Reading your file',
  uploading: 'Saving a private copy',
  parsing: 'Filling in your profile',
  waiting: 'Filling in your profile',
}

export function summarize(document: ParsedDocument) {
  const r = document.resume
  const parts: [number, string, string][] = [
    [r.experience.length, 'role', 'roles'],
    [r.education.length, 'school', 'schools'],
    [r.projects.length, 'project', 'projects'],
    [r.skills.reduce((sum, group) => sum + group.items.length, 0), 'skill', 'skills'],
    [r.activities.length + r.achievements.length, 'activity or award', 'activities and awards'],
  ]
  return parts.filter(([count]) => count > 0).map(([count, one, many]) => `${count} ${count === 1 ? one : many}`).join(', ')
}

export function ResumeStep({ document, onParsed, onSkip, disabled }: {
  document: ParsedDocument | null
  onParsed: (document: ParsedDocument) => void
  onSkip: () => void
  disabled: boolean
}) {
  const [status, setStatus] = useState<Status>(document ? { kind: 'done', document } : { kind: 'idle' })
  const [pasting, setPasting] = useState(false)
  const [pasted, setPasted] = useState('')
  const [dragging, setDragging] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const controller = useRef<AbortController>(undefined)
  const working = status.kind === 'working'

  useEffect(() => () => controller.current?.abort(), [])
  useEffect(() => {
    if (status.kind !== 'working') return
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - status.started) / 1000)), 500)
    return () => clearInterval(timer)
  }, [status])

  async function run(name: string, task: (onStage: (stage: Stage, detail?: string) => void, signal: AbortSignal) => Promise<ParsedDocument>) {
    controller.current?.abort()
    const abort = new AbortController()
    controller.current = abort
    const started = Date.now()
    setElapsed(0)
    setStatus({ kind: 'working', stage: 'reading', name, started })
    try {
      const parsed = await task((stage, detail) => setStatus({ kind: 'working', stage, detail, name, started }), abort.signal)
      setStatus({ kind: 'done', document: parsed })
      onParsed(parsed)
    } catch (failure) {
      if ((failure as Error).name === 'AbortError') return
      const message = failure instanceof ExtractError || failure instanceof ParseError ? failure.message
        : 'Something went wrong while reading your resume. Try again.'
      if (!(failure instanceof ExtractError) && !(failure instanceof ParseError)) console.error('resume_parse_failed', failure)
      setStatus({ kind: 'error', message })
    }
  }

  function chooseFile(file: File | undefined) {
    if (!file || disabled) return
    setPasting(false)
    void run(file.name, (onStage, signal) => parseResumeFile(file, onStage, signal).then((result) => result.document))
  }

  function onDrop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    chooseFile(event.dataTransfer.files[0])
  }

  if (status.kind === 'done') {
    const doc = status.document
    const summary = summarize(doc)
    const notResume = doc.report.document_kind === 'not_resume'
    return (
      <div className="space-y-(--ob-sm)">
        <div className={cn('flex items-start gap-3 rounded-2xl border p-(--ob-md)', notResume ? 'border-risky/40 bg-risky-soft' : 'border-line-strong bg-canvas')}>
          <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', notResume ? 'bg-canvas text-risky' : 'bg-ink text-white')} aria-hidden>
            {notResume ? <AlertTriangle className="size-[18px]" /> : <Check className="size-[18px]" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{doc.file_name ?? 'Pasted resume'}</p>
            <p className="mt-0.5 text-sm text-ink-muted" role="status">
              {notResume ? 'This doesn’t look like a resume. You can use it anyway or choose another file.'
                : summary ? `Found ${summary}.` : 'We read your file. Add the details on the next step.'}
            </p>
          </div>
        </div>
        <button type="button" disabled={disabled} onClick={() => { setStatus({ kind: 'idle' }); input.current?.click() }}
          className="flex items-center gap-1.5 text-sm font-medium text-ink-muted underline-offset-4 hover:text-ink hover:underline disabled:opacity-50">
          <RotateCcw className="size-3.5" aria-hidden /> Use a different file
        </button>
        <input ref={input} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden onChange={(event) => { chooseFile(event.target.files?.[0]); event.target.value = '' }} />
      </div>
    )
  }

  return (
    <div className="space-y-(--ob-sm)">
      {pasting ? (
        <div>
          <label htmlFor="resume-text" className="mb-(--ob-sm) block text-sm font-semibold">Paste your resume</label>
          <textarea id="resume-text" value={pasted} maxLength={60000} disabled={working} onChange={(event) => setPasted(event.target.value)}
            placeholder="Paste everything: contact details, education, experience, projects and skills."
            className="h-[calc(var(--ob-note)*1.6)] w-full resize-none rounded-xl border border-line-strong bg-canvas p-3 text-base leading-relaxed outline-none placeholder:text-ink-muted focus:border-ink focus:ring-2 focus:ring-ink/10 sm:text-sm" />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Button size="md" disabled={working || disabled || pasted.trim().length < 20}
              onClick={() => void run('Pasted resume', (onStage, signal) => parseResumeText(pasted, onStage, signal))}>
              {working ? 'Reading…' : 'Read this text'}
            </Button>
            <Button variant="ghost" size="md" disabled={working} onClick={() => setPasting(false)}>Upload a file instead</Button>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(event) => { event.preventDefault(); if (!working) setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={cn('relative grid min-h-[calc(var(--ob-card)*2.9)] place-items-center rounded-2xl border border-dashed px-5 py-(--ob-md) text-center transition-colors',
            dragging ? 'border-ink bg-surface' : 'border-line-strong bg-canvas', working && 'border-solid')}
        >
          {status.kind === 'working' ? (
            <div className="w-full max-w-[340px] text-left" role="status" aria-live="polite">
              <p className="mb-3 flex items-center gap-2 truncate text-sm font-semibold"><FileText className="size-4 shrink-0" aria-hidden /> {status.name}</p>
              <ol className="space-y-2 text-sm">
                {stageOrder.map((stage) => {
                  const current = status.stage === 'waiting' ? 'parsing' : status.stage
                  const done = stageOrder.indexOf(stage) < stageOrder.indexOf(current)
                  const active = stage === current
                  return (
                    <li key={stage} className={cn('flex items-center gap-2', done || active ? 'text-ink' : 'text-ink-subtle')}>
                      {done ? <Check className="size-4" aria-hidden /> : active ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <span className="size-4" aria-hidden />}
                      <span>{stageLabel[stage]}</span>
                      {active && stage === 'parsing' && <span className="ml-auto tabular-nums text-ink-muted">{elapsed}s</span>}
                      {stage === 'uploading' && done && status.detail && <span className="ml-auto text-ink-muted">{status.detail}</span>}
                    </li>
                  )
                })}
              </ol>
              {status.stage === 'waiting' && status.detail && <p className="mt-3 text-xs text-ink-muted">{status.detail}</p>}
            </div>
          ) : (
            <div>
              <span className="mx-auto mb-3 grid size-11 place-items-center rounded-xl bg-surface" aria-hidden><Upload className="size-5" /></span>
              <p className="text-[15px] font-semibold">Drop your resume here</p>
              <p className="mt-1 text-sm text-ink-muted">PDF, Word, a photo or a text file, up to 10 MB</p>
              <Button size="md" className="mt-(--ob-sm)" disabled={disabled} onClick={() => input.current?.click()}>Choose a file</Button>
            </div>
          )}
          <input ref={input} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-label="Resume file" onChange={(event) => { chooseFile(event.target.files?.[0]); event.target.value = '' }} />
        </div>
      )}
      {status.kind === 'error' && <p className="rounded-xl bg-invalid-soft px-3.5 py-3 text-[13.5px] leading-snug text-invalid" role="alert">{status.message}</p>}
      {!working && (
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
          {!pasting && <button type="button" disabled={disabled} onClick={() => setPasting(true)} className="flex items-center gap-1.5 font-medium text-ink-muted underline-offset-4 hover:text-ink hover:underline disabled:opacity-50">
            <ClipboardPaste className="size-3.5" aria-hidden /> Paste text instead
          </button>}
          <button type="button" disabled={disabled} onClick={onSkip} className="font-medium text-ink-muted underline-offset-4 hover:text-ink hover:underline disabled:opacity-50">
            I don’t have a resume yet
          </button>
        </div>
      )}
    </div>
  )
}
