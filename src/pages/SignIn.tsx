import { useState, type FormEvent } from 'react'
import { auth, type SignInResult } from '../auth/authClient'
import { Eye, EyeOff, GoogleG } from '../components/Icons'
import { LogoMark } from '../components/Logo'
import ui from '../components/ui.module.css'
import { GOOGLE_WEB_CLIENT_ID } from '../config'
import { href, navigate } from '../lib/router'
import type { Session } from '../lib/session'
import { isNative, Shell } from '../native/shell'
import s from './Auth.module.css'

type Mode = 'sign-in' | 'register' | 'forgot'

interface Props {
  mode: Mode
  params: URLSearchParams
  session: Session
}

/** "Sign in to open Task Reminder." when an app sent the person here. */
function returnCopy(ret: string, session: Session): string {
  try {
    const host = new URL(ret).hostname
    const app = session.registry.apps.find((a) => new URL(a.url).hostname === host)
    return app ? `Sign in to open ${app.name}.` : 'Sign in to carry on where you were.'
  } catch {
    return 'Sign in to carry on where you were.'
  }
}

const COPY: Record<Mode, { title: string; sub: string }> = {
  'sign-in': { title: 'Welcome back', sub: 'One account opens every Eternivity app.' },
  register: { title: 'Create your account', sub: 'Free, and it works in every Eternivity app.' },
  forgot: { title: 'Reset your password', sub: 'We will email you a link to choose a new one.' },
}

export default function SignIn({ mode, params, session }: Props) {
  const [identifier, setIdentifier] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState<null | 'form' | 'google'>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const ret = params.get('return')
  const keep = ret ? { return: ret } : undefined
  const googleEnabled = isNative() && GOOGLE_WEB_CLIENT_ID.length > 0

  async function finish(result: SignInResult) {
    if (result.status === 'MFA_REQUIRED') {
      navigate('mfa', { token: result.tempToken, ...(ret ? { return: ret } : {}) })
      return
    }
    const me = await session.completeSignIn()
    if (!me) setError('Signed in, but the session did not stick. Try again.')
    // App's guard moves on (home, or back to the app that asked) once the account is loaded.
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setNotice(null)
    setBusy('form')
    try {
      if (mode === 'sign-in') {
        await finish(await auth.login(identifier.trim(), password))
      } else if (mode === 'register') {
        await auth.register(username.trim(), email.trim(), password)
        await finish({ status: 'SUCCESS' })
      } else {
        await auth.forgotPassword(email.trim())
        setNotice('If that email has an account, a reset link is on its way. Open it on this phone or any browser.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setBusy(null)
    }
  }

  async function google() {
    setError(null)
    setBusy('google')
    try {
      const { idToken } = await Shell.googleSignIn({ webClientId: GOOGLE_WEB_CLIENT_ID })
      await finish(await auth.google(idToken))
    } catch (err) {
      const code = (err as { code?: string }).code
      if (code !== 'CANCELLED') setError(err instanceof Error ? err.message : 'Google sign-in failed')
    } finally {
      setBusy(null)
    }
  }

  const passwordField = (autoComplete: string) => (
    <label className={ui.field}>
      <span className={ui.label}>Password</span>
      <span className={s.passwordWrap}>
        <input
          className={ui.input}
          type={showPassword ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={mode === 'register' ? 8 : undefined}
        />
        <button
          type="button"
          className={s.reveal}
          onClick={() => setShowPassword((v) => !v)}
          aria-label={showPassword ? 'Hide password' : 'Show password'}
        >
          {showPassword ? <EyeOff /> : <Eye />}
        </button>
      </span>
    </label>
  )

  return (
    <main className={`${ui.screen} ${s.screen}`}>
      <header className={s.brand}>
        <LogoMark size={52} />
      </header>

      <div className={s.heading}>
        <h1>{COPY[mode].title}</h1>
        <p>{ret && mode === 'sign-in' ? returnCopy(ret, session) : COPY[mode].sub}</p>
      </div>

      {mode !== 'forgot' && googleEnabled && (
        <>
          <button type="button" className={ui.secondary} onClick={google} disabled={busy !== null}>
            {busy === 'google' ? <span className={ui.spinner} /> : <GoogleG />}
            Continue with Google
          </button>
          <div className={s.divider}>
            <span>or</span>
          </div>
        </>
      )}

      <form className={s.form} onSubmit={submit} noValidate={false}>
        {mode === 'sign-in' && (
          <label className={ui.field}>
            <span className={ui.label}>Email or username</span>
            <input
              className={ui.input}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
            />
          </label>
        )}
        {mode === 'register' && (
          <label className={ui.field}>
            <span className={ui.label}>Username</span>
            <input
              className={ui.input}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              minLength={3}
            />
          </label>
        )}
        {mode !== 'sign-in' && (
          <label className={ui.field}>
            <span className={ui.label}>Email</span>
            <input
              className={ui.input}
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
        )}
        {mode === 'sign-in' && passwordField('current-password')}
        {mode === 'register' && passwordField('new-password')}

        {error && (
          <p className={ui.error} role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className={ui.notice} role="status">
            {notice}
          </p>
        )}

        <button type="submit" className={ui.primary} disabled={busy !== null}>
          {busy === 'form' && <span className={ui.spinner} />}
          {mode === 'sign-in' ? 'Sign in' : mode === 'register' ? 'Create account' : 'Send reset link'}
        </button>
      </form>

      <nav className={s.links}>
        {mode === 'sign-in' && (
          <>
            <a href={href('forgot', keep)}>Forgot password?</a>
            <p>
              New here? <a href={href('register', keep)}>Create an account</a>
            </p>
          </>
        )}
        {mode !== 'sign-in' && (
          <p>
            Have an account? <a href={href('sign-in', keep)}>Sign in</a>
          </p>
        )}
      </nav>

      <p className={s.legal}>
        By continuing you agree to the <a href="https://eternivity.com/safe-usage">terms of use</a> and{' '}
        <a href="https://eternivity.com/privacy">privacy policy</a>.
      </p>
    </main>
  )
}
