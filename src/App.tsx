import { useEffect } from 'react'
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

const PUBLIC_ROUTES = new Set(['sign-in', 'register', 'forgot', 'mfa'])

export default function App() {
  const session = useSession()
  const { route, params } = useLocation()
  const { status, verified } = session

  // Warm connections and app files in the background (also on the sign-in screen) so opening an app is quick.
  const { registry } = session
  useEffect(() => {
    warmUp(registry.apps.filter((a) => a.status !== 'hidden'))
  }, [registry])

  useEffect(() => {
    if (status !== 'starting') SplashScreen.hide().catch(() => undefined)
  }, [status])

  // Guards: signed-out people only see the sign-in screens; signed-in people skip them.
  useEffect(() => {
    if (status === 'signed-out' && !PUBLIC_ROUTES.has(route)) {
      navigate('sign-in', undefined, true)
    } else if (status === 'signed-in' && verified && PUBLIC_ROUTES.has(route)) {
      // An app sent the person here (its session ran out) but the launcher could refresh it: go back.
      if (!returnToApp(params.get('return'))) navigate('home', undefined, true)
    }
  }, [status, verified, route, params])

  if (status === 'starting') return <Splash />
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
