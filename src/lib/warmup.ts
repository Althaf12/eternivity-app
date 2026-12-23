import { Shell } from '../native/shell'
import type { RegistryApp } from '../registry/schema'

/**
 * Makes opening an app fast. The launcher (app.eternivity.com) and every app (*.eternivity.com) are the same
 * site, so they share the WebView's HTTP cache and connections. In the background we:
 *  1. open connections to each app's host (DNS + TLS done before the tap);
 *  2. read each app's index.html and prefetch the scripts and styles it names, so the tap only waits for the
 *     small HTML page and the app's own API calls. The files are content-hashed and cached for a long time,
 *     so after the first run this costs a few hundred bytes per app.
 */

interface Asset {
  url: string
  as: 'script' | 'style'
}

/** Pulls the script, modulepreload and stylesheet URLs out of an app's index.html. Same host only. */
export function assetsFromHtml(html: string, pageUrl: string): Asset[] {
  const base = new URL(pageUrl)
  const out = new Map<string, Asset>()
  const tagRe = /<(script|link)\b([^>]*)>/gi
  let m: RegExpExecArray | null
  while ((m = tagRe.exec(html))) {
    const tag = m[1].toLowerCase()
    const attrs = m[2]
    const attr = (name: string) => new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, 'i').exec(attrs)?.[1]
    let href: string | undefined
    let as: Asset['as'] | undefined
    if (tag === 'script') {
      href = attr('src')
      as = 'script'
    } else {
      const rel = (attr('rel') || '').toLowerCase()
      if (rel === 'stylesheet') as = 'style'
      else if (rel === 'modulepreload') as = 'script'
      href = as ? attr('href') : undefined
    }
    if (!href || !as) continue
    let u: URL
    try {
      u = new URL(href, base)
    } catch {
      continue
    }
    if (u.protocol !== 'https:' || u.host !== base.host) continue
    out.set(u.href, { url: u.href, as })
  }
  return [...out.values()]
}

const added = new Set<string>()
const WARM_KEY = 'eternivity.warmedAt'

function addLink(rel: string, href: string, opts: { as?: string; crossOrigin?: boolean } = {}) {
  const key = `${rel}|${href}|${opts.crossOrigin ? 'c' : ''}`
  if (added.has(key)) return
  added.add(key)
  const l = document.createElement('link')
  l.rel = rel
  l.href = href
  if (opts.as) l.as = opts.as
  if (opts.crossOrigin) l.crossOrigin = 'anonymous'
  document.head.appendChild(l)
}

function saveData(): boolean {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
  return !!c?.saveData
}

/** Connections first (cheap, immediate), files once the launcher is idle. Safe to call repeatedly. */
export function warmUp(apps: RegistryApp[]): void {
  for (const app of apps) {
    const origin = new URL(app.url).origin
    // Two pools: the page navigation is not CORS, the module scripts are.
    addLink('preconnect', origin)
    addLink('preconnect', origin, { crossOrigin: true })
  }
  if (saveData()) return
  // The files are cached for a long time: refresh the list at most every 10 minutes (the launcher reloads
  // each time someone comes back to it).
  try {
    const last = Number(sessionStorage.getItem(WARM_KEY) || 0)
    if (Date.now() - last < 10 * 60_000) return
    sessionStorage.setItem(WARM_KEY, String(Date.now()))
  } catch {
    // no sessionStorage: warm every time
  }
  const run = async () => {
    for (const app of apps) {
      try {
        const res = await Shell.http({ url: app.url, method: 'GET' })
        if (res.status < 200 || res.status >= 300) continue
        for (const a of assetsFromHtml(res.data, app.url)) {
          // No crossorigin attribute: a plain request sends cookies, like the app's own same-origin request.
          // Chromium keeps requests with and without cookies apart in its cache, so an anonymous prefetch
          // would be downloaded again when the app opens.
          addLink('prefetch', a.url, { as: a.as })
        }
      } catch {
        // offline: nothing to warm
      }
    }
  }
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback
  if (idle) idle(() => void run(), { timeout: 1500 })
  else setTimeout(() => void run(), 300)
}
