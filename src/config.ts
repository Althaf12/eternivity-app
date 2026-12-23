export const AUTH_BASE_URL: string = import.meta.env.VITE_AUTH_BASE_URL || 'https://auth.eternivity.com'
export const PORTAL_URL: string = import.meta.env.VITE_PORTAL_URL || 'https://eternivity.com'
export const REGISTRY_URL: string = import.meta.env.VITE_REGISTRY_URL || `${PORTAL_URL}/apps.json`
export const GOOGLE_WEB_CLIENT_ID: string = import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID || ''
/** Bumped with every release; compared against registry minShellVersion. */
export const SHELL_VERSION: string = __APP_VERSION__
