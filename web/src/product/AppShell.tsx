import type { ReactNode } from 'react'
import {
  Home,
  Users,
  PenLine,
  KanbanSquare,
  Sparkles,
  BarChart3,
  Search,
  IdCard,
  Database,
  Settings,
  ChevronRight,
  Send,
  History,
} from 'lucide-react'
import { LogoMark } from '@/brand/Logo'
import { cn } from '@/lib/cn'
import { Avatar } from './frame'
import { user } from '@/data/demo'

export type AppNav = 'home' | 'discover' | 'drafts' | 'pipeline' | 'proof' | 'insights'

const items: { id: AppNav; label: string; icon: typeof Home; count?: number; chevron?: boolean }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'discover', label: 'Discover', icon: Users },
  { id: 'drafts', label: 'Drafts', icon: PenLine, count: 3 },
  { id: 'pipeline', label: 'Pipeline', icon: KanbanSquare },
  { id: 'proof', label: 'Projects', icon: Sparkles },
  { id: 'insights', label: 'Insights', icon: BarChart3 },
]

/**
 * Post-login application shell. Mirrors the Cal.com app layout: a quiet grey
 * sidebar and one white rounded panel that holds the page.
 */
export function AppShell({ active, children, className }: { active: AppNav; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex h-full min-h-[640px] bg-surface-app font-sans text-ink', className)}>
      <aside className="flex w-[232px] shrink-0 flex-col px-3 pb-3 pt-4">
        <div className="flex items-center justify-between px-2 pb-4">
          <span className="flex items-center gap-2">
            <LogoMark className="size-[22px]" />
            <span className="display text-[18px] tracking-[-0.03em]">standout</span>
          </span>
          <span className="flex items-center gap-2.5 pl-2 text-ink-muted">
            <Search className="size-4" />
            <span className="relative">
              <Avatar src={user.photo} name={user.name} className="size-6 ring-0" />
              <span className="absolute -bottom-0.5 -right-0.5 size-2 rounded-full bg-live ring-2 ring-surface-app" />
            </span>
          </span>
        </div>
        <nav className="space-y-0.5">
          {items.map(({ id, label, icon: Icon, count, chevron }) => (
            <div
              key={id}
              className={cn(
                'flex h-8 items-center gap-2.5 rounded-lg px-2 text-[14px] font-medium',
                active === id ? 'bg-surface-2 text-ink' : 'text-ink/85',
              )}
            >
              <Icon className="size-4 text-ink/80" strokeWidth={1.8} />
              <span className="flex-1">{label}</span>
              {count ? <span className="rounded bg-canvas px-1.5 text-[11px] text-ink-muted shadow-soft">{count}</span> : null}
              {chevron ? <ChevronRight className="size-3.5 text-ink-subtle" /> : null}
            </div>
          ))}
        </nav>
        <div className="mt-auto space-y-0.5">
          {[
            { label: 'Public profile', icon: IdCard },
            { label: 'Data & Method', icon: Database },
            { label: 'Settings', icon: Settings },
          ].map(({ label, icon: Icon }) => (
            <div key={label} className="flex h-8 items-center gap-2.5 rounded-lg px-2 text-[14px] font-medium text-ink/85">
              <Icon className="size-4 text-ink/80" strokeWidth={1.8} />
              {label}
            </div>
          ))}
          <p className="px-2 pt-2 text-[10px] text-ink-subtle">© 2026 Standout</p>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col py-2 pr-2">
        <main className="min-h-0 flex-1 overflow-hidden rounded-2xl border border-line bg-canvas">{children}</main>
        <div className="flex h-7 items-center justify-end gap-3 px-2 text-[12px] font-medium text-ink-muted">
          <span className="flex items-center gap-1">
            <Send className="size-3" /> Assistant
          </span>
          <History className="size-3" />
        </div>
      </div>
    </div>
  )
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-6 px-8 pb-6 pt-7">
      <div className="min-w-[260px] flex-1">
        <h1 className="display text-[22px] text-ink-strong">{title}</h1>
        {subtitle ? <p className="mt-1 text-[14px] text-ink-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  )
}
