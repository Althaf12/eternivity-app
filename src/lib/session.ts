import { useCallback, useEffect, useState } from 'react'
import { auth, AuthError, type User } from '../auth/authClient'
import { Shell } from '../native/shell'
import { bundledRegistry, cachedRegistry, loadRegistry, type RegistrySource } from '../registry/loadRegistry'
import type { Registry } from '../registry/schema'
import { cachedUser, saveUser } from './storage'

export type Status = 'starting' | 'signed-in' | 'signed-out' | 'offline'

export interface Session {
  status: Status
  user: User | null
  registry: Registry
  registrySource: RegistrySource
  /** True when the account could not be checked because there is no connection. */
  offline: boolean
  /** True once the server has answered (or the network check failed) at least once. */
  verified: boolean
  reload: () => Promise<void>
  /** Call after a successful sign-in: loads the account. Returns it, or null if sign-in did not stick. */
  completeSignIn: () => Promise<User | null>
  signOut: () => Promise<void>
}

function secureHosts(registry: Registry): string[] {
  return registry.apps.filter((a) => a.secureScreen).map((a) => new URL(a.url).hostname)
}

export function isTrustedReturn(url: string | null): url is string {
  if (!url) return false
  try {
    const u = new URL(url)
    const host = u.hostname.toLowerCase()
    return (
      u.protocol === 'https:' &&
      !u.port &&
      !u.username &&
      (host === 'eternivity.com' || /^[a-z0-9-]+\.eternivity\.com$/.test(host)) &&
      host !== 'app.eternivity.com'
    )
  } catch {
    return false
  }
}

export function useSession(): Session {
  const [status, setStatus] = useState<Status>('starting')
  const [user, setUser] = useState<User | null>(null)
  const [registry, setRegistry] = useState<Registry>(bundledRegistry)
  const [registrySource, setRegistrySource] = useState<RegistrySource>('bundled')
  const [offline, setOffline] = useState(false)
  const [verified, setVerified] = useState(false)

  const refreshRegistry = useCallback(async () => {
    const { registry: r, source } = await loadRegistry()
    setRegistry(r)
    setRegistrySource(source)
    Shell.setSecureHosts({ hosts: secureHosts(r) }).catch(() => undefined)
  }, [])

  const checkAccount = useCallback(async () => {
    try {
      const me = await auth.me()
      setVerified(true)
      setOffline(false)
      setUser(me)
      setStatus(me ? 'signed-in' : 'signed-out')
      await saveUser(me)
      return me
    } catch (e) {
      setVerified(true)
      if (e instanceof AuthError && e.status === 0) {
        setOffline(true)
        // Keep showing the last known account offline; the apps themselves need the network anyway.
        const cached = await cachedUser()
        setUser(cached)
        setStatus(cached ? 'signed-in' : 'offline')
        return cached
      }
      setStatus('signed-out')
      return null
    }
  }, [])

  const reload = useCallback(async () => {
    await Promise.all([checkAccount(), refreshRegistry()])
  }, [checkAccount, refreshRegistry])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      // Draw from the saved copies first, then confirm with the server.
      const [u, r] = await Promise.all([cachedUser(), cachedRegistry()])
      if (cancelled) return
      if (r) setRegistry(r)
      if (u) {
        setUser(u)
        setStatus('signed-in')
      } else {
        // Nobody has signed in on this phone: show the welcome page now, without waiting for the network.
        setStatus('signed-out')
      }
      await reload()
    })()
    return () => {
      cancelled = true
    }
  }, [reload])

  const completeSignIn = useCallback(async () => {
    const me = await checkAccount()
    return me
  }, [checkAccount])

  const signOut = useCallback(async () => {
    await auth.logout()
    await Shell.clearCookies().catch(() => undefined)
    await saveUser(null)
    setUser(null)
    setStatus('signed-out')
  }, [])

  return { status, user, registry, registrySource, offline, verified, reload, completeSignIn, signOut }
}
