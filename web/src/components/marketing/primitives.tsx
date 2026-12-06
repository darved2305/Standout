import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { cn } from '@/lib/cn'
import { Eyebrow } from '@/components/ui/Pill'

export function Container({ children, className, id, lazy = true }: { children: ReactNode; className?: string; id?: string; lazy?: boolean }) {
  return (
    <section id={id} className={cn('mx-auto w-full max-w-[1272px] scroll-mt-24 px-5 sm:px-8', lazy && 'cv-auto', className)}>
      {children}
    </section>
  )
}

/** Section heading: optional eyebrow tag, big two-line Cal Sans title, muted lead. */
export function Heading({
  eyebrow,
  title,
  lead,
  className,
  center = false,
}: {
  eyebrow?: string
  title: ReactNode
  lead?: ReactNode
  className?: string
  center?: boolean
}) {
  return (
    <Reveal className={cn(center && 'text-center', className)}>
      {eyebrow ? <Eyebrow className="mb-5">{eyebrow}</Eyebrow> : null}
      <h2 className="display text-[40px] text-ink sm:text-[52px] lg:text-[60px]">{title}</h2>
      {lead ? <p className={cn('mt-5 max-w-[560px] text-[19px] leading-[1.5] text-ink-muted sm:text-[21px]', center && 'mx-auto')}>{lead}</p> : null}
    </Reveal>
  )
}

/** Fade-and-rise on scroll into view. */
export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.05 }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  )
}

/** Rounded media stage that hosts product UI: plain grey, or a real photo (public/media/bg). */
export function Stage({ children, className, image }: { children: ReactNode; className?: string; image?: 'office' | 'team' | 'colleagues' | 'desk' | 'night' }) {
  return (
    <div className={cn('relative isolate overflow-hidden rounded-[24px]', !image && 'bg-surface', className)}>
      {image ? (
        <>
          <img src={`/media/bg/${image}.jpg`} alt="" aria-hidden decoding="async" loading="lazy" className="absolute inset-0 -z-10 size-full object-cover" />
          <div aria-hidden className="absolute inset-0 -z-10 bg-black/10" />
        </>
      ) : null}
      {children}
    </div>
  )
}
