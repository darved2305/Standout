import { Button } from './Button'
import { GoogleIcon } from './GoogleIcon'

export function GoogleAuthButton({ onClick, disabled, label }: { onClick: () => void; disabled: boolean; label: string }) {
  return (
    <Button size="lg" className="mt-8 w-full" disabled={disabled} onClick={onClick}>
      <span className="grid size-5 place-items-center rounded-full bg-white">
        <GoogleIcon className="size-3.5" />
      </span>
      {label}
    </Button>
  )
}
