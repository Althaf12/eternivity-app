import { useEffect, useState } from 'react'
import { Browser } from '@capacitor/browser'
import AppIcon from '../components/AppIcon'
import { ChevronRight, Refresh } from '../components/Icons'
import { Wordmark } from '../components/Logo'
import ui from '../components/ui.module.css'
import { SHELL_VERSION } from '../config'
import { navigate } from '../lib/router'
import type { Session } from '../lib/session'
import { compareVersions, tilesFor, type Tile } from '../registry/schema'
import s from './Home.module.css'

const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.eternivity.app'

function greeting(d = new Date()): string {
  const h = d.getHours()
  if (h < 5) return 'Good night'
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

export function Avatar({ name, image, size = 44 }: { name: string; image?: string; size?: number }) {
  const [broken, setBroken] = useState(false)
  if (image && !broken) {
    return (
      <img
        src={image}
        alt=""
        width={size}
        height={size}
        style={{ borderRadius: '50%', objectFit: 'cover' }}
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
      />
    )
  }
  return (
    <span className={s.initial} style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {(name || '?').charAt(0).toUpperCase()}
    </span>
  )
}

export default function Home({ session }: { session: Session }) {
  const { user, registry } = session
  const [refreshing, setRefreshing] = useState(false)
  const [updateFor, setUpdateFor] = useState<Tile | null>(null)
  const [opening, setOpening] = useState<string | null>(null)

  // Coming back with the back button may restore this page as it was: clear the "opening" state.
  useEffect(() => {
    const reset = () => setOpening(null)
    window.addEventListener('pageshow', reset)
    return () => window.removeEventListener('pageshow', reset)
  }, [])

  if (!user) return null

  const tiles = tilesFor(registry, user.services, SHELL_VERSION)
  const mustUpdate = compareVersions(SHELL_VERSION, registry.minSupportedShellVersion) < 0

  function open(tile: Tile) {
    if (tile.needsUpdate) {
      setUpdateFor(tile)
      return
    }
    setOpening(tile.id)
    // Let the pressed state paint before the WebView starts the navigation.
    requestAnimationFrame(() => {
      location.href = tile.url
    })
  }

  async function refresh() {
    setRefreshing(true)
    await session.reload().finally(() => setRefreshing(false))
  }

  return (
    <main className={`${ui.screen} ${s.screen}`}>
      <div className={ui.topbar}>
        <Wordmark />
        <button className={ui.iconButton} onClick={() => navigate('settings')} aria-label="Account and settings">
          <Avatar name={user.username} image={user.profileImageUrl} />
        </button>
      </div>

      <section className={s.hello}>
        <p className={s.kicker}>{greeting()},</p>
        <h1>{user.username}</h1>
      </section>

      {session.offline && (
        <p className={s.offline} role="status">
          You are offline. Apps open again when you are back online.
        </p>
      )}

      {mustUpdate && (
        <button className={s.updateBanner} onClick={() => Browser.open({ url: PLAY_URL }).catch(() => undefined)}>
          A new version of Eternivity is required. Tap to update.
        </button>
      )}

      <section aria-labelledby="apps-title" className={s.apps}>
        <div className={s.sectionHead}>
          <h2 id="apps-title">Your apps</h2>
          <button className={s.refresh} onClick={refresh} disabled={refreshing} aria-label="Refresh">
            {refreshing ? <span className={ui.spinner} /> : <Refresh />}
          </button>
        </div>

        {tiles.length === 0 ? (
          <p className={s.empty}>No apps on this account yet. Tap refresh, or check your subscriptions on eternivity.com.</p>
        ) : (
          <ul className={s.grid}>
            {tiles.map((t, i) => (
              <li key={t.id} style={{ animationDelay: `${i * 45}ms` }}>
                <button
                  className={s.tile}
                  data-opening={opening === t.id || undefined}
                  aria-busy={opening === t.id || undefined}
                  onClick={() => open(t)}
                  style={{ ['--app' as string]: t.color }}
                >
                  <AppIcon app={t} size={52} />
                  <span className={s.tileText}>
                    <span className={s.tileName}>
                      {t.name}
                      {t.status === 'beta' && <span className={s.beta}>Beta</span>}
                    </span>
                    <span className={s.tileSummary}>{t.needsUpdate ? 'Update the app to open this' : t.summary}</span>
                  </span>
                  {opening === t.id ? <span className={ui.spinner} aria-label="Opening" /> : <ChevronRight />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className={s.footnote}>New Eternivity apps appear here on their own. No update needed.</p>

      {updateFor && (
        <div className={s.sheetBackdrop} onClick={() => setUpdateFor(null)}>
          <div className={s.sheet} role="dialog" aria-modal="true" aria-labelledby="update-title" onClick={(e) => e.stopPropagation()}>
            <AppIcon app={updateFor} size={56} />
            <h2 id="update-title">Update Eternivity</h2>
            <p>{updateFor.name} needs a newer version of this app.</p>
            <button className={ui.primary} onClick={() => Browser.open({ url: PLAY_URL }).catch(() => undefined)}>
              Open Google Play
            </button>
            <button className={ui.ghost} onClick={() => setUpdateFor(null)}>
              Not now
            </button>
          </div>
        </div>
      )}
    </main>
  )
}
