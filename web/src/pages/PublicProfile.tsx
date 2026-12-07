import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { buildJsonLd, type PublicProfile as Profile } from '@shared/profile/public.ts'
import { handleProblem } from '@shared/profile/handle.ts'
import { LogoMark } from '@/brand/Logo'
import { Button } from '@/components/ui/Button'
import { PublicProfileView } from '@/components/profile/PublicProfileView'
import { fetchPublicProfile, jsonUrl, profileUrl, recordView, type PublicResult } from '@/lib/profile/public'
import NotFound from '@/pages/NotFound'

type State = { kind: 'loading' } | PublicResult

/** Title, link-preview text, robots and JSON-LD for the open profile; removed again on leaving the page. */
function usePageMeta(profile: Profile | null) {
  useEffect(() => {
    if (!profile) return
    const url = profileUrl(profile.handle)
    const description = profile.direction ?? `${profile.name} on Standout`
    const previousTitle = document.title
    document.title = `${profile.name} | Standout`
    const added: Element[] = []
    const meta = (attr: 'name' | 'property', key: string, content: string) => {
      const tag = document.createElement('meta')
      tag.setAttribute(attr, key)
      tag.content = content
      document.head.append(tag)
      added.push(tag)
    }
    meta('name', 'description', description)
    meta('name', 'robots', 'noindex, nofollow')
    meta('property', 'og:type', 'profile')
    meta('property', 'og:title', profile.name)
    meta('property', 'og:description', description)
    meta('property', 'og:url', url)
    meta('name', 'twitter:card', 'summary')
    const alternate = document.createElement('link')
    alternate.rel = 'alternate'
    alternate.type = 'application/json'
    alternate.href = jsonUrl(profile.handle)
    const script = document.createElement('script')
    script.type = 'application/ld+json'
    script.textContent = JSON.stringify(buildJsonLd(profile, url)).replace(/</g, '\\u003c')
    document.head.append(alternate, script)
    added.push(alternate, script)
    return () => { document.title = previousTitle; added.forEach((node) => node.remove()) }
  }, [profile])
}

export default function PublicProfile() {
  const { handle = '' } = useParams()
  const valid = !handleProblem(handle)
  const [state, setState] = useState<State>({ kind: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!valid) return
    const controller = new AbortController()
    void fetchPublicProfile(handle, controller.signal).then((result) => {
      if (controller.signal.aborted) return
      setState(result)
      if (result.kind === 'ok') recordView(handle)
    })
    return () => controller.abort()
  }, [handle, valid, attempt])

  usePageMeta(state.kind === 'ok' ? state.profile : null)

  if (!valid || state.kind === 'missing') return <NotFound />
  return (
    <main className="min-h-dvh bg-surface-app px-5 pb-12 pt-10 sm:pt-16">
      {state.kind === 'loading' && (
        <div role="status" aria-label="Loading profile" className="mx-auto max-w-2xl animate-pulse space-y-4">
          <div className="h-12 w-3/4 rounded-xl bg-surface-2" />
          <div className="h-5 w-1/2 rounded-lg bg-surface-2" />
          <div className="mt-8 h-56 rounded-3xl border border-line-strong bg-canvas" />
        </div>
      )}
      {(state.kind === 'busy' || state.kind === 'error') && (
        <div role="alert" className="mx-auto max-w-md rounded-3xl border border-line-strong bg-canvas p-6 text-sm shadow-soft">
          <h1 className="text-base font-semibold">{state.kind === 'busy' ? 'Too many visits just now' : 'This profile didn’t load'}</h1>
          <p className="mt-1 text-ink-muted">{state.kind === 'busy' ? 'Wait a minute and open the link again.' : 'Check your connection and try again.'}</p>
          <Button className="mt-4" onClick={() => { setState({ kind: 'loading' }); setAttempt((value) => value + 1) }}>Try again</Button>
        </div>
      )}
      {state.kind === 'ok' && <PublicProfileView profile={state.profile} jsonHref={jsonUrl(state.profile.handle)} />}
      <p className="mx-auto mt-8 flex max-w-2xl items-center gap-2 text-xs text-ink-muted">
        <LogoMark className="size-5" /> <Link to="/" className="underline-offset-2 hover:underline">Made with Standout</Link>
      </p>
    </main>
  )
}
