import { ButtonLink } from '@/components/ui/Button'
import { Logo } from '@/brand/Logo'

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <Logo className="justify-center" />
        <h1 className="display mt-10 text-[44px]">This page doesn't exist.</h1>
        <p className="mt-3 text-ink-muted">We couldn't find what you were looking for.</p>
        <ButtonLink to="/" size="lg" className="mt-8">
          Back home
        </ButtonLink>
      </div>
    </div>
  )
}
