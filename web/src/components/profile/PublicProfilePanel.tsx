import { useEffect, useMemo, useState } from 'react'
import { Check, Copy, Eye, EyeOff, ExternalLink, Loader2, ShieldCheck } from 'lucide-react'
import { handleProblem, suggestHandle } from '@shared/profile/handle.ts'
import { buildPublicProfile, publicSections, sectionTitles, type PublicSection } from '@shared/profile/public.ts'
import type { Resume } from '@shared/resume/schema.ts'
import { Button } from '@/components/ui/Button'
import { PublicProfileView } from '@/components/profile/PublicProfileView'
import { cn } from '@/lib/cn'
import { useCandidateProfile } from '@/lib/profile/context'
import { handleAvailable, jsonUrl, loadOriginalResume, profileUrl, useViewCounts, usePublicSettings, type PublicSettings, type SaveFailure } from '@/lib/profile/public'

const failureText: Record<SaveFailure, string> = {
  taken: 'That handle is taken. Try another.',
  invalid: 'That handle can’t be used. Try another.',
  unfinished: 'Finish your profile before you publish it.',
  failed: 'We couldn’t save. Try again.',
}

const countIn = (resume: Resume | null, section: PublicSection) =>
  !resume ? 0 : section === 'links' ? resume.basics.links.length : resume[section].length

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const units: Record<PublicSection, [string, string]> = { education: ['entry', 'entries'], experience: ['role', 'roles'], projects: ['project', 'projects'], skills: ['group', 'groups'], links: ['link', 'links'] }

function Switch({ checked, onChange, label, busy }: { checked: boolean; onChange: (next: boolean) => void; label: string; busy: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={busy} onClick={() => onChange(!checked)}
      className={cn('relative h-7 w-12 shrink-0 rounded-full border transition-colors disabled:opacity-60', checked ? 'border-ink bg-ink' : 'border-line-strong bg-surface-2')}>
      <span className={cn('absolute left-0.5 top-0.5 size-5 rounded-full bg-canvas shadow-soft transition-transform', checked && 'translate-x-5')} />
    </button>
  )
}

export function PublicProfilePanel() {
  const { profile } = useCandidateProfile()
  const { state, reload, save } = usePublicSettings()
  if (!profile) return null
  return (
    <section aria-labelledby="public-title" className="mt-10 rounded-3xl border border-line-strong bg-canvas p-6 sm:p-8">
      {state.kind === 'loading' && <div role="status" aria-label="Loading public profile settings" className="h-24 animate-pulse rounded-2xl bg-surface" />}
      {state.kind === 'error' && (
        <div role="alert" className="text-sm">
          <h2 id="public-title" className="text-lg font-semibold">Public profile</h2>
          <p className="mt-1 text-ink-muted">We couldn’t load these settings.</p>
          <Button className="mt-3" size="sm" onClick={reload}>Try again</Button>
        </div>
      )}
      {state.kind === 'ready' && <Settings saved={state.settings} save={save} />}
    </section>
  )
}

function Settings({ saved, save }: { saved: PublicSettings | null; save: ReturnType<typeof usePublicSettings>['save'] }) {
  const { profile } = useCandidateProfile()
  const resume = profile!.resume
  const [enabled, setEnabled] = useState(saved?.enabled ?? false)
  const [handle, setHandle] = useState(saved?.handle ?? suggestHandle(profile!.display_name))
  const [sections, setSections] = useState<PublicSection[]>(saved?.sections ?? publicSections.filter((section) => countIn(resume, section) > 0))
  const [checked, setChecked] = useState<{ handle: string; free: boolean | null } | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [original, setOriginal] = useState<Resume | null | undefined>(undefined)
  const views = useViewCounts(saved?.enabled ?? false)

  const problem = handleProblem(handle)
  const dirty = !saved || saved.enabled !== enabled || saved.handle !== handle || saved.sections.join() !== [...sections].sort().join()
  const live = saved?.enabled === true
  const checkable = enabled && !problem && handle !== saved?.handle
  const answer = checked?.handle === handle ? checked.free : undefined
  const availability = !checkable ? 'idle' : answer === undefined ? 'checking' : answer === null ? 'unknown' : answer ? 'free' : 'taken'

  useEffect(() => {
    if (!checkable) return
    let active = true
    const timer = setTimeout(() => { void handleAvailable(handle).then((free) => { if (active) setChecked({ handle, free }) }) }, 400)
    return () => { active = false; clearTimeout(timer) }
  }, [handle, checkable])

  useEffect(() => {
    if (!previewing || original !== undefined) return
    let active = true
    void loadOriginalResume(profile!.resume_document_id).then((value) => { if (active) setOriginal(value) })
    return () => { active = false }
  }, [previewing, original, profile])

  const preview = useMemo(() => original === undefined ? null : buildPublicProfile({
    handle: handle || 'your-handle', name: profile!.display_name, direction: profile!.direction, headline: resume?.basics.headline ?? null,
    updated_at: '', sections, resume, original,
  }), [original, handle, sections, profile, resume])

  async function submit(next: { enabled: boolean }) {
    setBusy(true); setMessage(null)
    const failure = await save({ handle, enabled: next.enabled, sections: [...sections].sort() })
    setBusy(false)
    if (failure) { setMessage({ ok: false, text: failureText[failure] }); if (failure === 'taken') setChecked({ handle, free: false }); return false }
    setMessage({ ok: true, text: next.enabled ? 'Saved. Your page is live.' : 'Your page is off. The link no longer opens it.' })
    return true
  }

  async function toggle(next: boolean) {
    if (!next && live) { if (await submit({ enabled: false })) setEnabled(false); return }
    setEnabled(next); setMessage(null)
  }

  function pick(section: PublicSection, on: boolean) {
    setSections((current) => on ? [...current, section] : current.filter((item) => item !== section))
    setMessage(null)
  }

  async function copy() {
    try { await navigator.clipboard.writeText(profileUrl(saved!.handle)); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { setMessage({ ok: false, text: 'Copy didn’t work. Select the link and copy it.' }) }
  }

  const handleNote = problem && handle ? problem : availability === 'taken' ? 'That handle is taken.' : availability === 'checking' ? 'Checking…' : availability === 'free' ? 'Available.' : availability === 'unknown' ? 'We couldn’t check this one. Saving will tell you.' : ''
  const handleBad = Boolean(handle && problem) || availability === 'taken'
  const canSave = !busy && !problem && availability !== 'taken' && availability !== 'checking' && (dirty || !live)

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="public-title" className="text-lg font-semibold">Public profile</h2>
          <p className="mt-1 max-w-xl text-sm text-ink-muted">A page you can link in your emails, so a founder can see your work in one tap. It is off until you turn it on.</p>
        </div>
        <Switch checked={enabled} onChange={(next) => void toggle(next)} label="Public profile" busy={busy} />
      </div>

      <p role="status" className={cn('mt-3 text-sm', message?.ok ? 'text-verified' : 'text-invalid', !message && 'hidden')}>{message?.text}</p>

      {enabled && (
        <div className="mt-6 space-y-6">
          <div>
            <label htmlFor="public-handle" className="text-sm font-medium">Your link</label>
            <div className="mt-1.5 flex h-11 items-stretch overflow-hidden rounded-[10px] border border-line-strong bg-canvas shadow-soft focus-within:border-ink focus-within:ring-2 focus-within:ring-ink/10">
              <span className="hidden items-center bg-surface px-3 text-sm text-ink-muted sm:flex">{window.location.host}/p/</span>
              <input id="public-handle" value={handle} maxLength={30} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={handleBad} aria-describedby="public-handle-note"
                onChange={(event) => { setHandle(event.target.value.toLowerCase().trim()); setMessage(null) }} className="min-w-0 flex-1 bg-transparent px-3 text-base outline-none sm:text-sm" />
            </div>
            <p id="public-handle-note" className={cn('mt-1.5 min-h-5 text-xs', handleBad ? 'text-invalid' : availability === 'free' ? 'text-verified' : 'text-ink-muted')}>{handleNote}</p>
          </div>

          <fieldset>
            <legend className="text-sm font-medium">What people can see</legend>
            <ul className="mt-2 divide-y divide-line rounded-2xl border border-line-strong">
              {publicSections.map((section) => {
                const count = countIn(resume, section)
                return (
                  <li key={section}>
                    <label className={cn('flex min-h-12 items-center gap-3 px-4 py-2.5 text-sm', count ? 'cursor-pointer' : 'opacity-60')}>
                      <input type="checkbox" className="size-4 accent-ink" disabled={!count} checked={count > 0 && sections.includes(section)} onChange={(event) => pick(section, event.target.checked)} />
                      <span className="font-medium">{sectionTitles[section]}</span>
                      <span className="ml-auto text-xs text-ink-muted">{count ? `${count} ${units[section][count === 1 ? 0 : 1]}` : 'Nothing in your resume'}</span>
                    </label>
                  </li>
                )
              })}
            </ul>
          </fieldset>

          <div className="flex items-start gap-3 rounded-2xl bg-surface p-4 text-[13px] leading-relaxed">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-verified" aria-hidden />
            <div className="space-y-1.5">
              <p><strong className="font-semibold">Shown:</strong> your name, what you’re looking for, and the sections ticked above.</p>
              <p><strong className="font-semibold">Never shown:</strong> your email, phone number, address, date of birth or resume file.</p>
              <p className="text-ink-muted">Anything you edited after uploading your resume is marked as not checked against the file, and so is any date that looks wrong. Search engines are asked not to list the page.</p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button size="lg" disabled={!canSave} onClick={() => void submit({ enabled: true })}>
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden />} {live ? 'Save changes' : 'Publish profile'}
            </Button>
            <Button size="lg" variant="secondary" aria-expanded={previewing} aria-controls="public-preview" onClick={() => setPreviewing((value) => !value)}>
              {previewing ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />} Preview as a founder
            </Button>
          </div>

          {previewing && (
            <div id="public-preview">
              <p className="mb-2 text-xs text-ink-muted">Your saved profile with the sections ticked above, as a founder would see it on a phone.</p>
              <div className="mx-auto max-h-[640px] max-w-sm overflow-y-auto rounded-[2rem] border-4 border-ink/90 bg-surface-app p-5">
                {preview ? <PublicProfileView profile={preview} jsonHref={null} /> : <div role="status" aria-label="Loading preview" className="h-40 animate-pulse rounded-2xl bg-surface-2" />}
              </div>
            </div>
          )}
        </div>
      )}

      {live && saved && (
        <div className="mt-6 border-t border-line pt-5">
          <p className="text-sm font-medium">Your page is live</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <a href={profileUrl(saved.handle)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 break-all text-sm underline underline-offset-4">{profileUrl(saved.handle).replace(/^https?:\/\//, '')} <ExternalLink className="size-3.5 shrink-0" aria-hidden /></a>
            <Button size="sm" variant="secondary" onClick={() => void copy()}>{copied ? <Check className="size-3.5" aria-hidden /> : <Copy className="size-3.5" aria-hidden />} {copied ? 'Copied' : 'Copy link'}</Button>
          </div>
          <p className="mt-1 text-xs text-ink-muted">For hiring tools, the same page as <a href={jsonUrl(saved.handle)} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">JSON</a>.</p>
          <p className="mt-4 text-sm" aria-live="polite">
            {views === null ? <span className="text-ink-muted">Counting…</span> : views === 'error' ? <span className="text-ink-muted">We couldn’t load the count.</span>
              : views.total === 0 ? <span className="text-ink-muted">Not opened yet. Add the link to an email and it will show up here.</span>
                : <><strong className="font-semibold">Opened {views.total === 1 ? 'once' : `${views.total} times`}</strong><span className="text-ink-muted">, {plural(views.week, 'time')} in the last 7 days. Visitors are not identified.</span></>}
          </p>
        </div>
      )}
    </>
  )
}
