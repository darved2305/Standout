import { useState } from 'react'
import { cn } from '@/lib/cn'

/** The company's logo, or its first letter if the image is missing or fails to load. */
export function CompanyLogo({ name, src, className, small }: { name: string; src: string | null; className?: string; small?: boolean }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className={cn('grid shrink-0 place-items-center overflow-hidden border border-line-strong bg-canvas', small ? 'size-5 rounded-md text-[10px]' : 'size-12 rounded-xl text-lg', className)} aria-hidden>
      {src && !failed
        ? <img src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="size-full object-contain" onError={() => setFailed(true)} />
        : <span className="display uppercase text-ink-muted">{[...name.trim()][0] ?? '?'}</span>}
    </span>
  )
}
