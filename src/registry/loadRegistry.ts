import { Preferences } from '@capacitor/preferences'
import { REGISTRY_URL } from '../config'
import { Shell, type HttpResult } from '../native/shell'
import defaultRegistry from './defaultRegistry.json'
import { parseRegistry, type Registry } from './schema'

const CACHE_KEY = 'registry.v1'

export type RegistrySource = 'network' | 'cache' | 'bundled'

/** Bundled copy: used on first launch offline and until the portal serves apps.json. */
export const bundledRegistry: Registry = parseRegistry(defaultRegistry)!

export async function cachedRegistry(): Promise<Registry | null> {
  try {
    const { value } = await Preferences.get({ key: CACHE_KEY })
    return value ? parseRegistry(JSON.parse(value)) : null
  } catch {
    return null
  }
}

/** Network first (no cache), then the saved copy, then the copy bundled in the app. */
// Fetched natively, so the portal needs no CORS header for it.
export async function loadRegistry(
  get: (url: string) => Promise<HttpResult> = (url) => Shell.http({ url, method: 'GET' }),
): Promise<{ registry: Registry; source: RegistrySource }> {
  try {
    const res = await get(`${REGISTRY_URL}?t=${Date.now()}`)
    if (res.status >= 200 && res.status < 300) {
      const parsed = parseRegistry(JSON.parse(res.data))
      if (parsed && parsed.apps.length > 0) {
        await Preferences.set({ key: CACHE_KEY, value: JSON.stringify(parsed) }).catch(() => undefined)
        return { registry: parsed, source: 'network' }
      }
    }
  } catch {
    // offline or not deployed yet
  }
  const cached = await cachedRegistry()
  if (cached && cached.apps.length > 0) return { registry: cached, source: 'cache' }
  return { registry: bundledRegistry, source: 'bundled' }
}
