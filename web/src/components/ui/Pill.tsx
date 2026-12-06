import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { brand, type EmailStatus } from '@/brand/colors'

/** Small outlined tag used above section headings ("Cal.ai", "App store"...). */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex h-6 items-center rounded-md border border-line-strong bg-canvas px-2 text-xs font-medium text-ink shadow-soft', className)}>
      {children}
    </span>
  )
}

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex h-6 items-center gap-1 rounded-md bg-surface px-2 text-xs font-medium text-ink-muted', className)}>
      {children}
    </span>
  )
}

export function StatusBadge({ status, className }: { status: EmailStatus; className?: string }) {
  const s = brand.status[status]
  return (
    <span
      className={cn('inline-flex h-5 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium', className)}
      style={{ color: s.fg, backgroundColor: s.bg }}
    >
      <span className="size-1.5 rounded-full" style={{ backgroundColor: s.fg }} />
      {s.label}
    </span>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded border border-line-strong bg-canvas px-1 font-sans text-[11px] font-medium text-ink-muted shadow-soft">
      {children}
    </kbd>
  )
}
