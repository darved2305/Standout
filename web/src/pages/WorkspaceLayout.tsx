import { Home, UserRound } from 'lucide-react'
import { Link, NavLink, Outlet } from 'react-router'
import { Logo } from '@/brand/Logo'
import { SignOutButton } from '@/components/ui/SignOutButton'
import { cn } from '@/lib/cn'

export default function WorkspaceLayout() {
  return (
    <div className="min-h-dvh bg-surface-app">
      <header className="border-b border-line bg-canvas">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 px-5 py-3 sm:px-8">
          <Link to="/app" aria-label="Standout workspace" className="mr-auto"><Logo /></Link>
          <nav aria-label="Workspace" className="order-last mt-2 flex basis-full gap-2 sm:order-none sm:mt-0 sm:basis-auto">
            <NavLink end to="/app" className={({ isActive }) => cn('flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium', isActive ? 'bg-surface text-ink' : 'text-ink-muted hover:bg-surface')}>
              <Home className="size-4" aria-hidden /> Home
            </NavLink>
            <NavLink to="/app/profile" className={({ isActive }) => cn('flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium', isActive ? 'bg-surface text-ink' : 'text-ink-muted hover:bg-surface')}>
              <UserRound className="size-4" aria-hidden /> Profile
            </NavLink>
          </nav>
          <SignOutButton />
        </div>
      </header>
      <Outlet />
    </div>
  )
}
