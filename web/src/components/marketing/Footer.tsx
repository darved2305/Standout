import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { Logo } from '@/brand/Logo'

const columns: { title: string; items: { label: string; href: string }[] }[] = [
  {
    title: 'Product',
    items: [
      { label: 'Discover', href: '/#features' },
      { label: 'Sources', href: '/#features' },
      { label: 'Draft review', href: '/#features' },
      { label: 'Projects', href: '/#features' },
      { label: 'Replies', href: '/#features' },
      { label: 'Assistant', href: '/#features' },
    ],
  },
  {
    title: 'Learn',
    items: [
      { label: 'How it works', href: '/#how-it-works' },
      { label: 'Where data comes from', href: '/#data' },
      { label: 'Public profiles', href: '/#agents' },
      { label: 'FAQ', href: '/#faq' },
    ],
  },
  {
    title: 'Founders',
    items: [
      { label: 'Opt out', href: '/opt-out' },
      { label: 'Send limits', href: '/opt-out#limits' },
    ],
  },
  {
    title: 'Account',
    items: [
      { label: 'Sign up', href: '/signup' },
      { label: 'Sign in', href: '/login' },
      { label: 'Reset password', href: '/forgot-password' },
    ],
  },
]

/** Giant wordmark with real footage playing inside the letters, as on Cal.com. */
function VideoWordmark() {
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = video.current
    if (!v || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause()), { threshold: 0.1 })
    io.observe(v)
    return () => io.disconnect()
  }, [])
  return (
    <div aria-hidden className="relative isolate select-none overflow-hidden">
      <video ref={video} className="absolute inset-0 size-full object-cover" muted loop playsInline preload="none" poster="/media/people-poster.jpg">
        <source src="/media/people.webm" type="video/webm" />
        <source src="/media/people.mp4" type="video/mp4" />
      </video>
      {/* White letters on the footer colour, multiplied over the video: the footage shows only inside the letters. */}
      <p className="display relative bg-night px-2 pb-[0.04em] text-center text-[25vw] leading-[0.8] tracking-[-0.05em] text-white mix-blend-multiply">standout</p>
    </div>
  )
}

export function Footer() {
  return (
    <footer className="relative overflow-hidden bg-night text-white">
      <div className="mx-auto max-w-[1272px] px-5 pb-12 pt-20 sm:px-8">
        <div className="grid gap-12 md:grid-cols-[1.4fr_repeat(4,1fr)]">
          <div className="max-w-xs">
            <Logo inverted />
            <p className="mt-4 text-[14px] leading-relaxed text-white/60">Cold email for students and early-career engineers writing to Indian startup founders.</p>
          </div>
          {columns.map((c) => (
            <div key={c.title}>
              <p className="text-[13px] font-semibold">{c.title}</p>
              <ul className="mt-4 space-y-2.5">
                {c.items.map((i) => (
                  <li key={i.label}>
                    {i.href.startsWith('/#') ? (
                      <a href={i.href} className="text-[13.5px] text-white/55 transition-colors hover:text-white">
                        {i.label}
                      </a>
                    ) : (
                      <Link to={i.href} className="text-[13.5px] text-white/55 transition-colors hover:text-white">
                        {i.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-16 flex flex-col justify-between gap-3 border-t border-white/10 pt-6 text-[12.5px] text-white/45 sm:flex-row">
          <span>Every email needs your click. Founders can <Link to="/opt-out" className="underline underline-offset-2 hover:text-white">opt out</Link> at any time.</span>
          <span>© 2026 Standout</span>
        </div>
      </div>
      <VideoWordmark />
    </footer>
  )
}
