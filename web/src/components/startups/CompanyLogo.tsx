import { useState } from 'react'
import { cn } from '@/lib/cn'

/** The company's logo, or its first letter if the image is missing or fails to load. */
export function CompanyLogo({ name, src, className }: { name: string; src: string | null; className?: string }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className={cn('grid size-12 shrink-0 place-items-center overflow-hidden rounded-xl border border-line-strong bg-canvas', className)} aria-hidden>
      {src && !failed
        ? <img src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="size-full object-contain" onError={() => setFailed(true)} />
        : <span className="display text-lg uppercase text-ink-muted">{[...name.trim()][0] ?? '?'}</span>}
    </span>
  )
}
