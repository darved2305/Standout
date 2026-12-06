import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useParams } from 'react-router'
import { Check } from 'lucide-react'
import { AppShell, type AppNav } from '@/product/AppShell'
import { AssistantScreen, ComposerScreen, DiscoverScreen, FactsScreen, PipelineScreen, ProjectsScreen, ReplyToast } from '@/product/screens'

/**
 * Scripted product films, recorded into the landing page videos by
 * scripts/record-films.mjs. Every frame is the real app UI. The camera
 * zooms toward what the cursor works on and eases back out, the way
 * Screen Studio and Cap recordings do.
 */
type S = Record<string, string | number | boolean | null | undefined>
type Step = {
  at: number
  cursor?: string // data-film target the cursor glides to
  click?: boolean
  zoom?: { target: string; scale: number } | null // null = zoom back out
  set?: S
  type?: { key: string; text: string; ms?: number } // types text into state[key]
}
type FilmDef = { duration: number; start: S; steps: Step[]; nav: (s: S) => AppNav; render: (s: S) => ReactNode; overlay?: (s: S) => ReactNode }

const W = 1400
const H = 800

const films: Record<string, FilmDef> = {
  tour: {
    duration: 21000,
    start: { scene: 'facts', facts: 1, selected: null, source: null, moved: false, toast: 'none' },
    nav: (s) => ({ facts: 'home', discover: 'discover', composer: 'drafts', pipeline: 'pipeline' })[s.scene as string] as AppNav,
    render: (s) => (
      <>
        {s.scene === 'facts' && <FactsScreen shown={s.facts as number} />}
        {s.scene === 'discover' && <DiscoverScreen selected={(s.selected as string) ?? undefined} />}
        {s.scene === 'composer' && <ComposerScreen openSource={s.source as number | null} />}
        {s.scene === 'pipeline' && <PipelineScreen moved={!!s.moved} />}
      </>
    ),
    overlay: (s) => (
      <AnimatePresence>
        {s.toast === 'sent' && <SentToast />}
        {s.toast === 'reply' && (
          <motion.div initial={{ opacity: 0, y: -10, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} className="absolute right-8 top-6 z-40">
            <ReplyToast id="f2" />
          </motion.div>
        )}
      </AnimatePresence>
    ),
    steps: [
      { at: 400, set: { facts: 2 } },
      { at: 750, set: { facts: 3 }, zoom: { target: 'facts-list', scale: 1.35 } },
      { at: 1100, set: { facts: 4 } },
      { at: 1450, set: { facts: 5 } },
      { at: 1800, set: { facts: 6 } },
      { at: 2600, zoom: null, cursor: 'confirm' },
      { at: 3500, click: true },
      { at: 3900, set: { scene: 'discover' } },
      { at: 4500, cursor: 'row-f1' },
      { at: 5000, zoom: { target: 'row-f1', scale: 1.55 }, set: { selected: 'f1' } },
      { at: 7000, zoom: null, cursor: 'draft' },
      { at: 7900, click: true },
      { at: 8300, set: { scene: 'composer', source: null } },
      { at: 9000, cursor: 'source-1' },
      { at: 9500, set: { source: 1 }, zoom: { target: 'source-1', scale: 1.55 } },
      { at: 11600, cursor: 'source-3', set: { source: null } },
      { at: 12100, set: { source: 3 } },
      { at: 13600, zoom: null, set: { source: null }, cursor: 'send' },
      { at: 14500, click: true, set: { toast: 'sent' } },
      { at: 16200, set: { scene: 'pipeline', toast: 'none' } },
      { at: 17000, set: { moved: true, toast: 'reply' }, cursor: 'card-arjun' },
      { at: 17600, zoom: { target: 'card-arjun', scale: 1.5 } },
      { at: 19800, zoom: null },
    ],
  },
  assistant: {
    duration: 13000,
    start: { q: '', asked: false, answered: false },
    nav: () => 'home',
    render: (s) => <AssistantScreen typed={s.q as string} asked={!!s.asked} answered={!!s.answered} />,
    steps: [
      { at: 300, cursor: 'ask-input' },
      { at: 900, click: true, zoom: { target: 'ask-input', scale: 1.35 } },
      { at: 1200, type: { key: 'q', text: 'Who should I write to this week?', ms: 55 } },
      { at: 3300, cursor: 'ask-send' },
      { at: 3900, click: true, set: { asked: true } },
      { at: 4300, zoom: null },
      { at: 5000, set: { answered: true } },
      { at: 5900, cursor: 'answer-table' },
      { at: 6400, zoom: { target: 'answer-table', scale: 1.3 } },
      { at: 10800, zoom: null },
    ],
  },
  discover: {
    duration: 11000,
    start: { selected: null },
    nav: () => 'discover',
    render: (s) => <DiscoverScreen selected={(s.selected as string) ?? undefined} />,
    steps: [
      { at: 500, cursor: 'row-f1' },
      { at: 1100, set: { selected: 'f1' }, zoom: { target: 'row-f1', scale: 1.6 } },
      { at: 3600, cursor: 'row-f2', set: { selected: null } },
      { at: 4100, set: { selected: 'f2' }, zoom: { target: 'row-f2', scale: 1.6 } },
      { at: 6600, zoom: null, cursor: 'draft', set: { selected: null } },
      { at: 7600, click: true },
      { at: 9200, cursor: 'row-f3' },
    ],
  },
  sources: {
    duration: 11500,
    start: { source: null, flagged: false },
    nav: () => 'drafts',
    render: (s) => <ComposerScreen openSource={s.source as number | null} flagged={!!s.flagged} review={false} />,
    steps: [
      { at: 500, cursor: 'source-1' },
      { at: 1000, set: { source: 1 }, zoom: { target: 'source-1', scale: 1.6 } },
      { at: 3300, cursor: 'source-3', set: { source: null } },
      { at: 3800, set: { source: 3 } },
      { at: 5800, zoom: null, set: { source: null, flagged: true } },
      { at: 6400, cursor: 'flagged', zoom: { target: 'flagged', scale: 1.7 } },
      { at: 9600, zoom: null },
    ],
  },
  review: {
    duration: 10000,
    start: {},
    nav: () => 'drafts',
    render: () => <ComposerScreen openSource={null} />,
    steps: [
      { at: 500, cursor: 'review' },
      { at: 1100, zoom: { target: 'review', scale: 1.9 } },
      { at: 3800, cursor: 'checklist', zoom: { target: 'checklist', scale: 1.7 } },
      { at: 6600, zoom: null, cursor: 'rewrite' },
      { at: 7400, click: true },
    ],
  },
  projects: {
    duration: 11000,
    start: { open: null },
    nav: () => 'proof',
    render: (s) => <ProjectsScreen open={s.open as number | null} />,
    steps: [
      { at: 500, cursor: 'project-0' },
      { at: 1200, click: true, set: { open: 0 } },
      { at: 1500, zoom: { target: 'project-0', scale: 1.55 } },
      { at: 4300, zoom: null, cursor: 'project-1' },
      { at: 5100, click: true, set: { open: 1 } },
      { at: 5400, zoom: { target: 'project-1', scale: 1.55 } },
      { at: 8600, zoom: null },
    ],
  },
  replies: {
    duration: 12000,
    start: { drawer: false, intent: false },
    nav: () => 'pipeline',
    render: (s) => <PipelineScreen moved drawer={!!s.drawer} intent={!!s.intent} />,
    steps: [
      { at: 500, cursor: 'card-arjun' },
      { at: 1300, click: true, set: { drawer: true } },
      { at: 2000, zoom: { target: 'reply-drawer', scale: 1.4 } },
      { at: 3200, set: { intent: true } },
      { at: 5000, cursor: 'reply-draft' },
      { at: 6000, click: true },
      { at: 8800, zoom: null },
    ],
  },
}

function SentToast() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      className="absolute bottom-10 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-xl bg-ink px-4 py-2.5 text-[14px] font-medium text-white shadow-float"
    >
      <Check className="size-4 text-live" /> Test sent to your inbox
    </motion.div>
  )
}

/** Position of an element in the camera's own (unscaled) coordinates. */
function offsetIn(el: HTMLElement, container: HTMLElement) {
  let x = 0
  let y = 0
  let node: HTMLElement | null = el
  while (node && node !== container) {
    x += node.offsetLeft
    y += node.offsetTop
    node = node.offsetParent as HTMLElement | null
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight }
}

function MacCursor({ x, y, pressed }: { x: number; y: number; pressed: boolean }) {
  return (
    <div className="pointer-events-none absolute left-0 top-0 z-50" style={{ transform: `translate(${x}px, ${y}px)`, transition: 'transform 900ms cubic-bezier(0.25, 1, 0.3, 1)' }}>
      <AnimatePresence>
        {pressed && (
          <motion.span
            initial={{ opacity: 0.55, scale: 0.3 }}
            animate={{ opacity: 0, scale: 1.6 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
            className="absolute -left-5 -top-5 size-10 rounded-full border-2 border-ink/40 bg-ink/10"
          />
        )}
      </AnimatePresence>
      <motion.svg width="30" height="30" viewBox="0 0 28 28" animate={{ scale: pressed ? 0.85 : 1 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }} style={{ filter: 'drop-shadow(0 3px 4px rgb(0 0 0 / 0.28))', transformOrigin: '4px 3px' }}>
        <path d="M5 3.5 L5 21 L9.6 16.8 L12.6 23.6 L15.6 22.3 L12.7 15.7 L19 15.5 Z" fill="#000" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
      </motion.svg>
    </div>
  )
}

export default function Film() {
  const { name = 'tour' } = useParams()
  const film = films[name] ?? films.tour
  const camera = useRef<HTMLDivElement>(null)
  const [t, setT] = useState(-1)
  const [cursor, setCursor] = useState({ x: W * 0.72, y: H * 0.7 })
  const [cam, setCam] = useState({ x: 0, y: 0, s: 1 })

  useEffect(() => {
    let raf = 0
    let start = 0
    ;(window as unknown as { __filmDuration: number }).__filmDuration = film.duration
    document.fonts.ready.then(() => {
      start = performance.now()
      ;(window as unknown as { __filmStarted: number }).__filmStarted = Date.now()
      const loop = () => {
        setT((performance.now() - start) % film.duration)
        raf = requestAnimationFrame(loop)
      }
      raf = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(raf)
  }, [film.duration])

  const state = useMemo(() => {
    const s: S = { ...film.start }
    for (const step of film.steps) {
      if (step.at > t) break
      if (step.set) Object.assign(s, step.set)
      if (step.type) {
        const ms = step.type.ms ?? 50
        s[step.type.key] = step.type.text.slice(0, Math.max(0, Math.floor((t - step.at) / ms)))
      }
    }
    return s
  }, [t, film])

  const latest = <K extends keyof Step>(key: K) => {
    let v: Step[K] | undefined
    let found = false
    for (const step of film.steps) {
      if (step.at > t) break
      if (key in step) {
        v = step[key]
        found = true
      }
    }
    return found ? v : undefined
  }
  const cursorTarget = latest('cursor')
  const zoom = latest('zoom')
  const pressed = film.steps.some((s) => s.click && t >= s.at && t < s.at + 200)
  const sceneKey = String(state.scene ?? '')

  useLayoutEffect(() => {
    const root = camera.current
    if (!root) return
    if (cursorTarget) {
      const el = root.querySelector<HTMLElement>(`[data-film="${cursorTarget}"]`)
      if (el) {
        const r = offsetIn(el, root)
        setCursor({ x: r.x + Math.min(r.w * 0.45, 140), y: r.y + r.h * 0.55 })
      }
    }
    if (zoom) {
      const el = root.querySelector<HTMLElement>(`[data-film="${zoom.target}"]`)
      if (el) {
        const r = offsetIn(el, root)
        const s = zoom.scale
        const cx = r.x + r.w / 2
        const cy = r.y + r.h / 2
        const x = Math.min(0, Math.max(W - W * s, W / 2 - cx * s))
        const y = Math.min(0, Math.max(H - H * s, H / 2 - cy * s))
        setCam({ x, y, s })
      }
    } else setCam({ x: 0, y: 0, s: 1 })
  }, [cursorTarget, zoom, sceneKey, state.open, state.drawer, state.intent, state.answered, state.flagged])

  return (
    <div className="relative h-dvh w-dvw overflow-hidden bg-surface-app" style={{ width: W, height: H }}>
      <div
        ref={camera}
        className="relative size-full origin-top-left"
        style={{ transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.s})`, transition: 'transform 1100ms cubic-bezier(0.65, 0, 0.35, 1)' }}
      >
        <AppShell active={film.nav(state)} className="h-full">
          <AnimatePresence mode="wait">
            <motion.div key={sceneKey} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} className="h-full">
              {film.render(state)}
            </motion.div>
          </AnimatePresence>
        </AppShell>
        {film.overlay?.(state)}
        <MacCursor x={cursor.x} y={cursor.y} pressed={pressed} />
      </div>
    </div>
  )
}
