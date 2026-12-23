import { isTrustedReturn } from './session'

const KEY = 'eternivity.lastReturn'

/**
 * Sends the person back to the app page that asked for sign-in. Refuses to bounce to the same page twice
 * within 15 seconds (an app that keeps answering 401 would otherwise loop between itself and the launcher).
 */
export function returnToApp(url: string | null, now: number = Date.now()): boolean {
  if (!isTrustedReturn(url)) return false
  try {
    const last = JSON.parse(sessionStorage.getItem(KEY) || 'null') as { url: string; at: number } | null
    if (last && last.url === url && now - last.at < 15000) return false
    sessionStorage.setItem(KEY, JSON.stringify({ url, at: now }))
  } catch {
    // sessionStorage unavailable: still allow the return
  }
  location.replace(url)
  return true
}
