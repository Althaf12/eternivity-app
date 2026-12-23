const KEY = 'eternivity.welcomePlace'

/** Going back to this page, from a sign-in screen or from a page of the site, returns to the same spot on it. */
export function keepPlace(): () => void {
  let place = 0
  try {
    place = Number(sessionStorage.getItem(KEY)) || 0
  } catch {
    // no sessionStorage: starts at the top
  }
  window.scrollTo(0, place)
  const save = () => {
    try {
      sessionStorage.setItem(KEY, String(Math.round(window.scrollY)))
    } catch {
      // best effort
    }
  }
  window.addEventListener('pagehide', save)
  return () => {
    window.removeEventListener('pagehide', save)
    save()
    // The next screen starts at its top
    window.scrollTo(0, 0)
  }
}

/** After signing in, so signing out later shows the page from its top. */
export function forgetPlace(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // best effort
  }
}
