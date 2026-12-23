import { useState, type FormEvent } from 'react'
import { auth } from '../auth/authClient'
import { ChevronLeft } from '../components/Icons'
import ui from '../components/ui.module.css'
import { navigate } from '../lib/router'
import type { Session } from '../lib/session'
import s from './Auth.module.css'

export default function Mfa({ params, session }: { params: URLSearchParams; session: Session }) {
  const token = params.get('token')
  const ret = params.get('return')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const back = () => navigate('sign-in', ret ? { return: ret } : undefined, true)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!token) return back()
    setBusy(true)
    setError(null)
    try {
      await auth.verifyMfa(token, code)
      const me = await session.completeSignIn()
      if (!me) setError('Verified, but the session did not stick. Sign in again.')
      // The guard in App moves on once signed in.
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That code did not work')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className={`${ui.screen} ${s.screen}`}>
      <div className={ui.topbar}>
        <button className={ui.iconButton} onClick={back} aria-label="Back to sign in">
          <ChevronLeft />
        </button>
      </div>
      <div className={s.heading}>
        <h1>Two-step check</h1>
        <p>Enter the 6-digit code from your authenticator app.</p>
      </div>
      <form className={s.form} onSubmit={submit}>
        <input
          className={`${ui.input} ${s.code}`}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          aria-label="6-digit code"
          autoFocus
          required
        />
        {error && (
          <p className={ui.error} role="alert">
            {error}
          </p>
        )}
        <button type="submit" className={ui.primary} disabled={busy || code.length !== 6}>
          {busy && <span className={ui.spinner} />}
          Verify
        </button>
      </form>
    </main>
  )
}
