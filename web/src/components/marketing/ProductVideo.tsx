import { useEffect, useRef } from 'react'
import { cn } from '@/lib/cn'

/**
 * A real recording of the app (made by scripts/record-films.mjs). Muted,
 * looped and inline like Cal.com's product videos; it only plays while on
 * screen, and shows the poster for people who prefer reduced motion.
 */
export function ProductVideo({ name, className, label }: { name: string; className?: string; label: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce) return
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) v.play().catch(() => {})
        else v.pause()
      },
      { threshold: 0.15 },
    )
    io.observe(v)
    return () => io.disconnect()
  }, [])
  return (
    <video
      ref={ref}
      className={cn('block h-auto w-full', className)}
      muted
      loop
      playsInline
      preload="metadata"
      poster={`/media/${name}-poster.jpg`}
      aria-label={label}
      width={2100}
      height={1200}
    >
      <source src={`/media/${name}.webm`} type="video/webm" />
      <source src={`/media/${name}.mp4`} type="video/mp4" />
    </video>
  )
}
