import { cn } from '@/lib/cn'

/**
 * Standout mark: three dots on a line, the middle one lifted and larger.
 * The one that stands out. Black and white only, legible at 16px.
 */
export function LogoMark({ className, inverted = false, title = 'Standout' }: { className?: string; inverted?: boolean; title?: string }) {
  const tile = inverted ? '#ffffff' : 'currentColor'
  const ink = inverted ? '#111111' : '#ffffff'
  return (
    <svg viewBox="0 0 32 32" role="img" aria-label={title} className={cn('size-7 shrink-0', className)}>
      <rect width="32" height="32" rx="8.5" fill={tile} />
      <circle cx="8.6" cy="20.6" r="2.6" fill={ink} />
      <circle cx="23.4" cy="20.6" r="2.6" fill={ink} />
      <circle cx="16" cy="11.6" r="4" fill={ink} />
    </svg>
  )
}

/** The mark without its tile, for use on dark buttons. */
export function LogoGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('size-5', className)}>
      <circle cx="7.4" cy="21.4" r="3" fill="currentColor" />
      <circle cx="24.6" cy="21.4" r="3" fill="currentColor" />
      <circle cx="16" cy="11" r="4.8" fill="currentColor" />
    </svg>
  )
}

export function Logo({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2', inverted ? 'text-white' : 'text-ink', className)}>
      <LogoMark inverted={inverted} className="size-[26px]" />
      <span className="display text-[21px] leading-none tracking-[-0.03em] sm:text-[23px]">standout</span>
    </span>
  )
}
