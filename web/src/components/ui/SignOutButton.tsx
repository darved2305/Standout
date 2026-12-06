import { useState } from 'react'
import { LogOut } from 'lucide-react'
import { useNavigate } from 'react-router'
import { useAuth } from '@/lib/auth/AuthProvider'
import { Button } from './Button'

export function SignOutButton() {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function exit() {
    setPending(true)
    setError('')
    const response = await signOut()
    if (response.ok) navigate('/login', { replace: true })
    else {
      setError(response.message)
      setPending(false)
    }
  }

  return (
    <div className="text-right">
      <Button variant="ghost" className="shrink-0" onClick={exit} disabled={pending}>
        <LogOut className="size-4" aria-hidden /> {pending ? 'Signing out…' : 'Sign out'}
      </Button>
      {error && <p className="mt-1 text-sm text-invalid" role="alert">{error}</p>}
    </div>
  )
}
