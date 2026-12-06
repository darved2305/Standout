import { ChartNoAxesColumn, Compass, Kanban, Settings, UserRound, UsersRound } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { Logo } from '@/brand/Logo'
import { SignOutButton } from '@/components/ui/SignOutButton'
import { accountPhoto, UserAvatar } from '@/components/ui/UserAvatar'
import { useAuth } from '@/lib/auth/AuthProvider'
import { useCandidateProfile } from '@/lib/profile/context'
import { cn } from '@/lib/cn'

const nav = [
  { to: '/app', label: 'Discover', icon: Compass, end: true, also: '/app/startups' },
  { to: '/app/people', label: 'People', icon: UsersRound, end: false, also: undefined as string | undefined },
  { to: '/app/pipeline', label: 'Pipeline', icon: Kanban, end: false, also: '/app/outreach' },
  { to: '/app/data', label: 'Data & method', icon: ChartNoAxesColumn, end: false, also: undefined as string | undefined },
  { to: '/app/profile', label: 'Profile', icon: UserRound, end: false, also: undefined as string | undefined },
  { to: '/app/settings', label: 'Settings', icon: Settings, end: false, also: undefined as string | undefined },
]

const linkClass = (active: boolean) =>
  cn('flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors', active ? 'bg-surface text-ink' : 'text-ink-muted hover:bg-surface hover:text-ink')

export default function WorkspaceLayout() {
  const { session } = useAuth()
  const { profile } = useCandidateProfile()
  const name = profile?.display_name || session?.user.email || ''
  const { pathname } = useLocation()
  return (
    <div className="min-h-dvh bg-surface-app lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="sticky top-0 z-20 border-b border-line bg-canvas lg:flex lg:h-dvh lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-3 px-5 py-3 lg:px-4 lg:py-5">
          <Link to="/app" aria-label="Standout workspace"><Logo /></Link>
          <div className="lg:hidden"><SignOutButton /></div>
        </div>
        <nav aria-label="Workspace" className="flex gap-1 overflow-x-auto px-3 pb-2 lg:flex-1 lg:flex-col lg:pb-0">
          {nav.map(({ to, label, icon: Icon, end, also }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => linkClass(isActive || (also !== undefined && pathname.startsWith(also)))}><Icon className="size-4" aria-hidden /> {label}</NavLink>
          ))}
        </nav>
        <div className="hidden border-t border-line p-3 lg:block">
          <div className="flex items-center gap-2.5 px-1 pb-2">
            <UserAvatar name={name} photo={accountPhoto(session?.user, 96)} className="size-8 rounded-lg" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{profile?.display_name}</p>
              <p className="truncate text-xs text-ink-muted">{session?.user.email}</p>
            </div>
          </div>
          <SignOutButton />
        </div>
      </aside>
      <div className="min-w-0"><Outlet /></div>
    </div>
  )
}
