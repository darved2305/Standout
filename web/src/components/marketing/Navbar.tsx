import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { Menu, X } from 'lucide-react'
import { Logo } from '@/brand/Logo'
import { ButtonLink } from '@/components/ui/Button'
import { Avatar } from '@/product/frame'
import { byId } from '@/data/demo'
import { cn } from '@/lib/cn'

const links = [
  { label: 'Product', href: '#features' },
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Data & Method', href: '#data' },
  { label: 'FAQ', href: '#faq' },
]

/** Floating frosted pill navigation, Cal.com style. */
export function Navbar() {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header className="fixed inset-x-0 top-2 z-30 px-3 sm:top-2 sm:px-6 lg:px-[6%]">
      <div
        className={cn(
          'mx-auto flex h-[60px] max-w-[1272px] items-center justify-between rounded-[18px] px-3 pl-4 transition-[background-color,box-shadow] duration-300 sm:px-4',
          'bg-surface/[0.86] backdrop-blur-md',
          scrolled && 'shadow-soft',
        )}
      >
        <div className="flex items-center gap-10">
          <Link to="/" aria-label="Standout home">
            <Logo />
          </Link>
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {links.map((l) => (
              <a
                key={l.label}
                href={l.href}
                className="flex h-9 items-center gap-1 rounded-[10px] px-3 text-sm font-medium text-ink transition-colors hover:bg-surface-2"
              >
                {l.label}
              </a>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-1.5">
          <a href="#founders" className="hidden h-9 items-center gap-2 rounded-[10px] px-3 text-sm font-medium hover:bg-surface-2 md:flex">
            <span className="flex -space-x-2">
              <Avatar src={byId.f3.photo} name={byId.f3.name} className="size-6" />
              <Avatar src={byId.f4.photo} name={byId.f4.name} className="size-6" />
            </span>
            For founders
          </a>
          <Link to="/login" className="hidden h-9 items-center rounded-[10px] px-3 text-sm font-medium hover:bg-surface-2 sm:flex">
            Sign in
          </Link>
          <ButtonLink to="/signup" size="md" className="hidden rounded-xl sm:inline-flex">
            Get started
          </ButtonLink>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="grid size-9 place-items-center rounded-[10px] hover:bg-surface-2 lg:hidden"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="mx-auto mt-2 max-w-[1272px] rounded-[18px] bg-canvas p-2 shadow-float ring-1 ring-black/5 lg:hidden"
            aria-label="Mobile"
          >
            {links.map((l) => (
              <a key={l.label} href={l.href} onClick={() => setOpen(false)} className="flex h-11 items-center rounded-xl px-3 text-[15px] font-medium hover:bg-surface">
                {l.label}
              </a>
            ))}
            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-line p-2 pt-3">
              <ButtonLink to="/login" variant="secondary" size="lg">
                Sign in
              </ButtonLink>
              <ButtonLink to="/signup" size="lg">
                Get started
              </ButtonLink>
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  )
}
