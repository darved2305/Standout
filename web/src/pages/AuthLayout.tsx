import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ShieldCheck } from 'lucide-react'
import { Logo } from '@/brand/Logo'
import { BrowserFrame } from '@/product/frame'
import { ProductVideo } from '@/components/marketing/ProductVideo'

/**
 * Split auth layout: the form on the left, a live product preview on a grey
 * stage on the right (hidden on small screens).
 */
export function AuthLayout({ children, footer }: { children: ReactNode; footer: ReactNode }) {
  return (
    <div className="grid min-h-dvh bg-canvas lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <div className="flex flex-col px-6 py-6 sm:px-10">
        <Link to="/" aria-label="Standout home" className="w-fit">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-12">{children}</div>
        <div className="text-center text-[14px] text-ink-muted">{footer}</div>
      </div>
      <div className="relative hidden p-3 lg:block">
        <div className="relative isolate flex h-full flex-col justify-between overflow-hidden rounded-[24px] p-10">
          <img src="/media/bg/desk.jpg" alt="" aria-hidden decoding="async" className="absolute inset-0 -z-10 size-full object-cover" />
          <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-b from-black/55 via-black/10 to-black/40" />
          <div className="max-w-[460px] text-white">
            <p className="display text-[34px] leading-[1.12]">Every personal line has a source.</p>
            <p className="mt-3 text-[15px] text-white/80">Hover any sentence to see where it came from. Lines without a source are flagged before you send.</p>
          </div>
          <div className="mx-auto w-full max-w-[720px]">
            <BrowserFrame url="app.standout.in/sources">
              <ProductVideo name="sources" label="Standout showing the source behind each sentence of a draft" />
            </BrowserFrame>
          </div>
          <p className="flex items-center gap-2 text-[13px] font-medium text-white/90">
            <ShieldCheck className="size-4" /> Send-only Gmail access. We never read your inbox.
          </p>
        </div>
      </div>
    </div>
  )
}

export function Divider() {
  return (
    <div className="my-6 flex items-center gap-3 text-[12px] font-medium uppercase tracking-wide text-ink-subtle">
      <span className="h-px flex-1 bg-line-strong" /> or <span className="h-px flex-1 bg-line-strong" />
    </div>
  )
}

export function FormAlert({ tone = 'error', children }: { tone?: 'error' | 'info' | 'success'; children: ReactNode }) {
  const cls =
    tone === 'error' ? 'bg-invalid-soft text-invalid' : tone === 'success' ? 'bg-verified-soft text-verified' : 'bg-surface text-ink-muted'
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-xl px-3.5 py-3 text-[13.5px] leading-snug ${cls}`}>
      {children}
    </div>
  )
}
