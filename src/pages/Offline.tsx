import { useState } from 'react'
import { CloudOff } from '../components/Icons'
import ui from '../components/ui.module.css'

export default function Offline({ onRetry }: { onRetry: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  return (
    <main className={ui.screen} style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center', gap: 16 }}>
      <span style={{ color: 'var(--text-3)' }}>
        <CloudOff size={48} />
      </span>
      <h1 style={{ fontSize: 26 }}>You are offline</h1>
      <p style={{ color: 'var(--text-2)', maxWidth: 320 }}>
        Eternivity needs the internet the first time you sign in. Check your connection and try again.
      </p>
      <button
        className={ui.primary}
        style={{ marginTop: 8, minWidth: 180 }}
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          await onRetry().finally(() => setBusy(false))
        }}
      >
        {busy && <span className={ui.spinner} />}
        Try again
      </button>
    </main>
  )
}
