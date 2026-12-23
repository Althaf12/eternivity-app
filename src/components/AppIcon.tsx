import { useState } from 'react'
import type { RegistryApp } from '../registry/schema'

/**
 * The app's icon from the registry; if that fails (offline, not deployed yet), the copy bundled in the app;
 * then the first letter on the app's colour.
 */
export default function AppIcon({ app, size = 52 }: { app: Pick<RegistryApp, 'id' | 'name' | 'icon' | 'color'>; size?: number }) {
  const sources = [app.icon, `/app-icons/${app.id}.webp`].filter((x): x is string => !!x)
  const [index, setIndex] = useState(0)
  const radius = Math.round(size * 0.27)

  if (index < sources.length) {
    return (
      <img
        src={sources[index]}
        alt=""
        width={size}
        height={size}
        style={{ borderRadius: radius, flexShrink: 0, background: 'var(--raised)' }}
        onError={() => setIndex((i) => i + 1)}
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        flexShrink: 0,
        background: app.color,
        color: '#0b1020',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'var(--display)',
        fontWeight: 700,
        fontSize: size * 0.44,
      }}
    >
      {app.name.charAt(0)}
    </span>
  )
}
