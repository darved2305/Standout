import { useState } from 'react'
import { captchaSiteKey } from './captcha'

export function useCaptcha() {
  const [token, setToken] = useState<string>()
  const [attempt, setAttempt] = useState(0)
  function reset() {
    setToken(undefined)
    setAttempt((value) => value + 1)
  }
  return { token, setToken, attempt, reset, waiting: Boolean(captchaSiteKey && !token) }
}
