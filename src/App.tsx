import { lazy, Suspense, useEffect } from 'react'
import { SplashScreen } from '@capacitor/splash-screen'
import { navigate, useLocation } from './lib/router'
import { returnToApp } from './lib/returnTo'
import { useSession } from './lib/session'
import { warmUp } from './lib/warmup'
import Home from './pages/Home'
import Mfa from './pages/Mfa'
import Offline from './pages/Offline'
import Settings from './pages/Settings'
import SignIn from './pages/SignIn'
import Splash from './pages/Splash'
import { forgetPlace } from './pages/Welcome/place'

// Its own file, so opening the app signed in never loads it
const Welcome = lazy(() => import('./pages/Welcome/Welcome'))

const PUBLIC_ROUTES = new Set(['sign-in', 'register', 'forgot', 'mfa'])

export default function App() {
  const session = useSession()
  const { route, params } = useLocation()
  const { status, verified, reload } = session

  // Warm connections and app files in the background (also on the sign-in screen) so opening an app is quick.
  const { registry } = session
  useEffect(() => {
    warmUp(registry.apps.filter((a) => a.status !== 'hidden'))
  }, [registry])

  useEffect(() => {
    if (status !== 'starting') SplashScreen.hide().catch(() => undefined)
  }, [status])

  useEffect(() => {
    if (status === 'signed-in') forgetPlace()
  }, [status])

  // Found no connection: look again when it returns, and when someone goes on to sign in.
  const wantsIn = PUBLIC_ROUTES.has(route)
  useEffect(() => {
    if (status !== 'offline') return
    const again = () => void reload()
    if (wantsIn) again()
    window.addEventListener('online', again)
    return () => window.removeEventListener('online', again)
  }, [status, wantsIn, reload])

  // Guards: signed-out people see the welcome page and the sign-in screens; signed-in people skip them.
  useEffect(() => {
    if ((status === 'signed-out' || status === 'offline') && route !== 'home' && !PUBLIC_ROUTES.has(route)) {
      navigate('home', undefined, true)
    } else if (status === 'signed-in' && verified && PUBLIC_ROUTES.has(route)) {
      // An app sent the person here (its session ran out) but the launcher could refresh it: go back.
      if (!returnToApp(params.get('return'))) navigate('home', undefined, true)
    }
  }, [status, verified, route, params])

  if (status === 'starting') return <Splash />
  if (route === 'home' && (status === 'signed-out' || status === 'offline')) {
    return (
      <Suspense fallback={<Splash />}>
        <Welcome />
      </Suspense>
    )
  }
  if (status === 'offline') return <Offline onRetry={session.reload} />

  switch (route) {
    case 'sign-in':
    case 'register':
    case 'forgot':
      return <SignIn key={route} mode={route} params={params} session={session} />
    case 'mfa':
      return <Mfa params={params} session={session} />
    case 'settings':
      return session.user ? <Settings session={session} /> : <Splash />
    default:
      return session.user ? <Home session={session} /> : <Splash />
  }
}
