import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from '../components/Icons'
import ui from '../components/ui.module.css'
import { PORTAL_URL } from '../config'
import { navigate } from '../lib/router'
import type { Session } from '../lib/session'
import { isNative, Shell } from '../native/shell'
import { Avatar } from './Home'
import s from './Settings.module.css'

const LOCK_DELAYS = [
  { minutes: 0, label: 'Immediately' },
  { minutes: 1, label: 'After 1 minute' },
  { minutes: 5, label: 'After 5 minutes' },
  { minutes: 15, label: 'After 15 minutes' },
]

export default function Settings({ session }: { session: Session }) {
  const user = session.user!
  const [lock, setLock] = useState<{ enabled: boolean; minutes: number; available: boolean } | null>(null)
  const [lockError, setLockError] = useState<string | null>(null)
  const [version, setVersion] = useState<string>('')
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    Shell.getAppLock().then(setLock).catch(() => setLock(null))
    Shell.info()
      .then((i) => setVersion(`${i.shellVersion}${i.versionCode ? ` (${i.versionCode})` : ''}${i.flavor === 'staging' ? ' staging' : ''}`))
      .catch(() => undefined)
  }, [])

  async function updateLock(next: { enabled: boolean; minutes: number }) {
    setLockError(null)
    try {
      if (next.enabled && !lock?.enabled) {
        // Confirm it works before turning it on, so nobody locks themselves out.
        const { success } = await Shell.biometricAuthenticate({ title: 'Turn on app lock' })
        if (!success) return
      }
      await Shell.setAppLock(next)
      setLock((l) => (l ? { ...l, ...next } : l))
    } catch (e) {
      setLockError(e instanceof Error ? e.message : 'Could not change app lock')
    }
  }

  async function signOut() {
    setBusy(true)
    await session.signOut().finally(() => setBusy(false))
    navigate('sign-in', undefined, true)
  }

  const providers = (user.authProviders ?? []).map((p) => (p === 'GOOGLE' ? 'Google' : p === 'LOCAL' ? 'Password' : p))

  return (
    <main className={`${ui.screen} ${s.screen}`}>
      <div className={ui.topbar}>
        <button className={ui.iconButton} onClick={() => history.length > 1 ? history.back() : navigate('home')} aria-label="Back">
          <ChevronLeft />
        </button>
        <h1 className={s.title}>Settings</h1>
        <span style={{ width: 44 }} />
      </div>

      <section className={s.profile}>
        <Avatar name={user.username} image={user.profileImageUrl} size={64} />
        <div className={s.profileText}>
          <strong>{user.username}</strong>
          <span>{user.email}</span>
          {providers.length > 0 && <span className={s.muted}>Signs in with {providers.join(' and ')}</span>}
        </div>
      </section>

      <section className={s.group} aria-label="Account">
        <a className={s.row} href={`${PORTAL_URL}/profile`}>
          <span>
            Account and security
            <small>Password, two-step check</small>
          </span>
          <ChevronRight />
        </a>
      </section>

      {isNative() && lock && (
        <section className={s.group} aria-label="App lock">
          <label className={s.row}>
            <span>
              App lock
              <small>{lock.available ? 'Fingerprint, face or screen lock' : 'Set up a screen lock on this phone first'}</small>
            </span>
            <input
              type="checkbox"
              role="switch"
              className={s.switch}
              checked={lock.enabled}
              disabled={!lock.available}
              onChange={(e) => updateLock({ enabled: e.target.checked, minutes: lock.minutes })}
            />
          </label>
          {lock.enabled && (
            <label className={s.row}>
              <span>Lock</span>
              <select
                className={s.select}
                value={lock.minutes}
                onChange={(e) => updateLock({ enabled: true, minutes: Number(e.target.value) })}
              >
                {LOCK_DELAYS.map((d) => (
                  <option key={d.minutes} value={d.minutes}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {lockError && <p className={`${ui.error} ${s.inlineError}`}>{lockError}</p>}
        </section>
      )}

      <section className={s.group} aria-label="About">
        <a className={s.row} href={`${PORTAL_URL}/privacy`}>
          <span>Privacy policy</span>
          <ChevronRight />
        </a>
        <a className={s.row} href={`${PORTAL_URL}/safe-usage`}>
          <span>Terms of use</span>
          <ChevronRight />
        </a>
        <a className={s.row} href={`${PORTAL_URL}/contact`}>
          <span>Help and contact</span>
          <ChevronRight />
        </a>
        <a
          className={s.row}
          href={`mailto:privacy@eternivity.com?subject=${encodeURIComponent('Delete my Eternivity account')}&body=${encodeURIComponent(`Please delete my account (${user.email}) and all its data.`)}`}
        >
          <span>
            Delete account
            <small>Asks us to delete your account and data</small>
          </span>
          <ChevronRight />
        </a>
      </section>

      <div className={s.signOut}>
        {confirmSignOut ? (
          <>
            <p>Sign out of every Eternivity app on this phone?</p>
            <div className={s.confirmRow}>
              <button className={ui.secondary} onClick={() => setConfirmSignOut(false)} disabled={busy}>
                Cancel
              </button>
              <button className={ui.danger} onClick={signOut} disabled={busy}>
                {busy && <span className={ui.spinner} />}
                Sign out
              </button>
            </div>
          </>
        ) : (
          <button className={ui.danger} onClick={() => setConfirmSignOut(true)}>
            Sign out
          </button>
        )}
      </div>

      {version && <p className={s.version}>Eternivity for Android {version}</p>}
    </main>
  )
}
