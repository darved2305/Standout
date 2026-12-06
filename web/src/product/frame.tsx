import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Lock, RotateCw, Share, Plus, Copy, ChevronLeft, ChevronRight, PanelLeft } from 'lucide-react'
import { cn } from '@/lib/cn'
import { LogoMark } from '@/brand/Logo'

/**
 * Renders children at a fixed design width and scales them down to fit the
 * container, so product previews look like crisp screenshots on any screen
 * (the way Cal.com shows its booking widget on mobile).
 */
export function Scaled({ width, children, className }: { width: number; children: ReactNode; className?: string }) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [height, setHeight] = useState<number | undefined>()

  useLayoutEffect(() => {
    const el = outer.current
    const content = inner.current
    if (!el || !content) return
    const update = () => {
      const s = Math.min(1, el.clientWidth / width)
      setScale(s)
      setHeight(content.offsetHeight * s)
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    ro.observe(content)
    return () => ro.disconnect()
  }, [width])

  return (
    <div ref={outer} className={cn('relative w-full', className)} style={{ height }}>
      <div ref={inner} style={{ width, transform: `scale(${scale})`, transformOrigin: 'top left' }} className="absolute left-0 top-0">
        {children}
      </div>
    </div>
  )
}

/** A Safari-style window with traffic lights and an address bar. */
export function BrowserFrame({ url, children, className }: { url: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('overflow-hidden rounded-[14px] bg-canvas shadow-float ring-1 ring-black/5', className)}>
      <div className="flex h-11 items-center gap-3 border-b border-line bg-[#fbfbfb] px-4">
        <div className="flex gap-1.5">
          <span className="size-3 rounded-full bg-[#ff5f57]" />
          <span className="size-3 rounded-full bg-[#febc2e]" />
          <span className="size-3 rounded-full bg-[#28c840]" />
        </div>
        <div className="flex items-center gap-2 text-ink-subtle">
          <PanelLeft className="size-4" />
          <ChevronLeft className="size-4" />
          <ChevronRight className="size-4" />
        </div>
        <div className="mx-auto flex h-7 w-[46%] items-center justify-between rounded-md bg-surface px-2.5 text-[12px] text-ink-muted">
          <LogoMark className="size-4 rounded-[4px] text-ink" />
          <span className="flex items-center gap-1">
            <Lock className="size-3" />
            {url}
          </span>
          <RotateCw className="size-3" />
        </div>
        <div className="flex items-center gap-3 text-ink-subtle">
          <Share className="size-4" />
          <Plus className="size-4" />
          <Copy className="size-4" />
        </div>
      </div>
      {children}
    </div>
  )
}

/** A macOS menu bar strip, like the one across the top of Cal.com's hero media. */
export function MenuBar({ status }: { status: string }) {
  return (
    <div className="flex h-8 items-center justify-between bg-white/55 px-5 text-[12.5px] font-medium text-ink backdrop-blur-md">
      <div className="flex items-center gap-5">
        <svg viewBox="0 0 14 17" className="h-3.5 w-3 fill-ink" aria-hidden>
          <path d="M11.6 9c0-2 1.6-2.9 1.7-3-1-1.4-2.4-1.6-2.9-1.6-1.2-.1-2.4.7-3 .7s-1.6-.7-2.6-.7C3.4 4.4 2 5.2 1.3 6.6c-1.5 2.6-.4 6.4 1 8.5.7 1 1.5 2.2 2.6 2.1 1-.1 1.4-.7 2.7-.7s1.6.7 2.7.7c1.1 0 1.8-1 2.5-2 .8-1.2 1.1-2.3 1.1-2.4 0 0-2.3-.9-2.3-3.8ZM9.6 3c.6-.7.9-1.6.8-2.5-.8 0-1.8.5-2.4 1.2-.5.6-1 1.6-.8 2.5.9.1 1.8-.5 2.4-1.2Z" />
        </svg>
        <span className="font-semibold">Safari</span>
        <span className="hidden sm:inline">File</span>
        <span className="hidden sm:inline">Edit</span>
        <span className="hidden sm:inline">View</span>
        <span className="hidden md:inline">Window</span>
        <span className="hidden md:inline">Help</span>
      </div>
      <div className="flex items-center gap-4">
        <span className="hidden items-center gap-1.5 sm:flex">
          <LogoMark className="size-3.5 text-ink" />
          {status}
        </span>
        <span>Mon 7 Dec 9:55</span>
      </div>
    </div>
  )
}

export function Avatar({ src, name, className }: { src: string; name: string; className?: string }) {
  return (
    <img
      src={src}
      alt={name}
      width={64}
      height={64}
      loading="lazy"
      decoding="async"
      className={cn('size-7 shrink-0 rounded-full bg-surface-2 object-cover ring-2 ring-white', className)}
    />
  )
}
