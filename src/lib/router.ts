import { useEffect, useState } from 'react'

export type Route = 'home' | 'sign-in' | 'register' | 'forgot' | 'mfa' | 'settings'

export interface Location {
  route: Route
  params: URLSearchParams
}

const ROUTES: Route[] = ['home', 'sign-in', 'register', 'forgot', 'mfa', 'settings']

export function parseHash(hash: string): Location {
  const raw = hash.replace(/^#\/?/, '')
  const [path, query = ''] = raw.split('?')
  const route = (ROUTES as string[]).includes(path) ? (path as Route) : 'home'
  return { route, params: new URLSearchParams(query) }
}

export function href(route: Route, params?: Record<string, string>): string {
  const q = params ? new URLSearchParams(params).toString() : ''
  return `#/${route === 'home' ? '' : route}${q ? `?${q}` : ''}`
}

export function navigate(route: Route, params?: Record<string, string>, replace = false): void {
  const target = href(route, params)
  if (replace) location.replace(target)
  else location.hash = target
}

export function useLocation(): Location {
  const [loc, setLoc] = useState(() => parseHash(location.hash))
  useEffect(() => {
    const on = () => setLoc(parseHash(location.hash))
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return loc
}
