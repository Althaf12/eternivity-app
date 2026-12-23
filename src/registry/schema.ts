/**
 * The app registry: the list of Eternivity apps the launcher shows. Served from the portal
 * (https://eternivity.com/apps.json) so a new app appears without a new Android release.
 */

export const SUPPORTED_SCHEMA_VERSION = 1

export type AppStatus = 'live' | 'beta' | 'hidden'

export interface RegistryApp {
  id: string
  serviceCode: string
  name: string
  summary: string
  url: string
  icon?: string
  color: string
  minShellVersion: string
  capabilities: string[]
  secureScreen: boolean
  status: AppStatus
}

export interface Registry {
  schemaVersion: number
  minSupportedShellVersion: string
  apps: RegistryApp[]
}

/** True for https://eternivity.com and https://<one label>.eternivity.com only. */
export function isTrustedUrl(raw: string): boolean {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return false
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return false
  const host = u.hostname.toLowerCase()
  if (host === 'eternivity.com') return true
  const parts = host.split('.')
  return parts.length === 3 && parts[1] === 'eternivity' && parts[2] === 'com' && /^[a-z0-9-]+$/.test(parts[0])
}

/** Compares dotted versions numerically: -1, 0 or 1. Missing parts count as 0. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0)
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d !== 0) return d < 0 ? -1 : 1
  }
  return 0
}

const str = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const COLOR = /^#[0-9a-fA-F]{6}$/
const VERSION = /^\d+(\.\d+){0,2}$/

function parseApp(raw: unknown): RegistryApp | null {
  if (!raw || typeof raw !== 'object') return null
  const a = raw as Record<string, unknown>
  if (!str(a.id) || !/^[a-z0-9-]+$/.test(a.id)) return null
  if (!str(a.serviceCode) || !str(a.name) || !str(a.url) || !isTrustedUrl(a.url)) return null
  const icon = str(a.icon) && (isTrustedUrl(a.icon) || a.icon.startsWith('/app-icons/')) ? a.icon : undefined
  const status: AppStatus = a.status === 'beta' || a.status === 'hidden' ? a.status : 'live'
  return {
    id: a.id,
    serviceCode: a.serviceCode,
    name: a.name,
    summary: str(a.summary) ? a.summary : '',
    url: a.url,
    icon,
    color: str(a.color) && COLOR.test(a.color) ? a.color : '#d4a55a',
    minShellVersion: str(a.minShellVersion) && VERSION.test(a.minShellVersion) ? a.minShellVersion : '0',
    capabilities: Array.isArray(a.capabilities) ? a.capabilities.filter(str) : [],
    secureScreen: a.secureScreen === true,
    status,
  }
}

/** Validates untrusted registry JSON. Returns null when the document as a whole is unusable. */
export function parseRegistry(raw: unknown): Registry | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.schemaVersion !== 'number' || r.schemaVersion < 1 || r.schemaVersion > SUPPORTED_SCHEMA_VERSION) return null
  if (!Array.isArray(r.apps)) return null
  const seen = new Set<string>()
  const apps: RegistryApp[] = []
  for (const item of r.apps) {
    const app = parseApp(item)
    if (app && !seen.has(app.id)) {
      seen.add(app.id)
      apps.push(app)
    }
  }
  return {
    schemaVersion: r.schemaVersion,
    minSupportedShellVersion:
      str(r.minSupportedShellVersion) && VERSION.test(r.minSupportedShellVersion) ? r.minSupportedShellVersion : '0',
    apps,
  }
}

export interface Tile extends RegistryApp {
  needsUpdate: boolean
}

/**
 * The apps to show a user: not hidden, and subscribed when the account lists services.
 * An account with no services map (older auth) sees every app.
 */
export function tilesFor(
  registry: Registry,
  services: Record<string, { status?: string }> | undefined,
  shellVersion: string,
): Tile[] {
  return registry.apps
    .filter((a) => a.status !== 'hidden')
    .filter((a) => {
      if (!services || Object.keys(services).length === 0) return true
      const s = services[a.serviceCode]
      return !!s && (s.status ?? '').toLowerCase() === 'active'
    })
    .map((a) => ({ ...a, needsUpdate: compareVersions(shellVersion, a.minShellVersion) < 0 }))
}
