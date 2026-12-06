import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { AppShell, type AppNav } from '@/product/AppShell'
import { AskScreen, ComposerScreen, DiscoverScreen, FactsScreen, PipelineScreen, ProjectsScreen } from '@/product/screens'

const screens: { id: string; nav: AppNav; label: string; render: () => React.ReactNode }[] = [
  { id: 'home', nav: 'home', label: 'Home', render: () => <AskScreen /> },
  { id: 'onboarding', nav: 'home', label: 'Your background', render: () => <FactsScreen /> },
  { id: 'discover', nav: 'discover', label: 'Discover', render: () => <DiscoverScreen /> },
  { id: 'composer', nav: 'drafts', label: 'Draft', render: () => <ComposerScreen /> },
  { id: 'projects', nav: 'proof', label: 'Projects', render: () => <ProjectsScreen /> },
  { id: 'pipeline', nav: 'pipeline', label: 'Pipeline', render: () => <PipelineScreen moved drawer intent /> },
]

/**
 * Post-login screens. In production this sits behind RequireAuth at /app.
 * /preview/app/* shows the same designs with demo data for review.
 */
export default function AppPreview() {
  const { screen = 'discover' } = useParams()
  const [cur] = useState(screen)
  const s = screens.find((x) => x.id === (screen ?? cur)) ?? screens[2]
  return (
    <div className="flex h-dvh flex-col">
      <div className="flex h-10 shrink-0 items-center gap-1 overflow-x-auto border-b border-line bg-canvas px-3 text-[12.5px]">
        <span className="mr-2 font-semibold">Design preview</span>
        {screens.map((x) => (
          <Link key={x.id} to={`/preview/app/${x.id}`} className={`rounded-md px-2 py-1 ${x.id === s.id ? 'bg-surface font-medium' : 'text-ink-muted hover:text-ink'}`}>
            {x.label}
          </Link>
        ))}
        <span className="ml-auto text-ink-subtle">Sample data</span>
      </div>
      <div className="min-h-0 flex-1">
        <AppShell active={s.nav} className="h-full">
          <div className="h-full overflow-auto">{s.render()}</div>
        </AppShell>
      </div>
    </div>
  )
}
