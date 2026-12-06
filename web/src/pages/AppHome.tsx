import { AppShell } from '@/product/AppShell'
import { AskScreen } from '@/product/screens'

/** Signed-in home. Real data wiring comes with the API (ROLLOUT Phase 1). */
export default function AppHome() {
  return (
    <div className="h-dvh">
      <AppShell active="home" className="h-full">
        <AskScreen />
      </AppShell>
    </div>
  )
}
