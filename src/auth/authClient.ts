import { AUTH_BASE_URL } from '../config'
import { Shell } from '../native/shell'

export interface ServiceInfo {
  plan?: string
  status?: string
  expiryDate?: string
}

export interface User {
  userId: string
  username: string
  email: string
  services?: Record<string, ServiceInfo>
  profileImageUrl?: string
  hasPassword?: boolean
  authProviders?: string[]
  mfaEnabled?: boolean
}

export type SignInResult = { status: 'SUCCESS' } | { status: 'MFA_REQUIRED'; tempToken: string }

export class AuthError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

type Http = typeof Shell.http

/** Exposed for tests. */
export function createAuthClient(http: Http, base: string = AUTH_BASE_URL) {
  const url = (path: string) => `${base}${path}`

  async function call(path: string, method: 'GET' | 'POST', body?: unknown) {
    let res
    try {
      res = await http({ url: url(path), method, body: body === undefined ? undefined : JSON.stringify(body) })
    } catch {
      throw new AuthError('No connection. Check your internet and try again.', 0)
    }
    let data: Record<string, unknown> = {}
    if (res.data) {
      try {
        data = JSON.parse(res.data)
      } catch {
        data = {}
      }
    }
    return { status: res.status, data }
  }

  function fail(status: number, data: Record<string, unknown>, fallback: string): never {
    const message = typeof data.message === 'string' && data.message ? data.message : fallback
    throw new AuthError(status === 429 ? message || 'Too many attempts. Wait a minute and try again.' : message, status)
  }

  function signInResult(status: number, data: Record<string, unknown>, fallback: string): SignInResult {
    if (status < 200 || status >= 300) fail(status, data, fallback)
    if (data.status === 'MFA_REQUIRED' && typeof data.tempToken === 'string') {
      return { status: 'MFA_REQUIRED', tempToken: data.tempToken }
    }
    return { status: 'SUCCESS' }
  }

  let refreshing: Promise<boolean> | null = null

  return {
    async login(identifier: string, password: string): Promise<SignInResult> {
      const { status, data } = await call('/api/auth/login', 'POST', { identifier, password })
      return signInResult(status, data, 'Wrong email/username or password')
    },

    async google(credential: string): Promise<SignInResult> {
      const { status, data } = await call('/api/auth/google', 'POST', { credential })
      return signInResult(status, data, 'Google sign-in failed')
    },

    async verifyMfa(tempToken: string, code: string): Promise<void> {
      const { status, data } = await call('/api/auth/mfa/verify', 'POST', { tempToken, code })
      if (status < 200 || status >= 300) fail(status, data, 'That code did not work')
    },

    async register(username: string, email: string, password: string): Promise<void> {
      const { status, data } = await call('/api/auth/register', 'POST', { username, email, password })
      if (status < 200 || status >= 300) fail(status, data, 'Could not create the account')
    },

    async forgotPassword(email: string): Promise<void> {
      const { status, data } = await call('/api/auth/forgot-password', 'POST', { email })
      if (status < 200 || status >= 300) fail(status, data, 'Could not send the reset email')
    },

    async refresh(): Promise<boolean> {
      if (!refreshing) {
        refreshing = call('/api/auth/refresh', 'POST')
          .then((r) => r.status >= 200 && r.status < 300)
          .catch(() => false)
          .finally(() => {
            refreshing = null
          })
      }
      return refreshing
    },

    /** Current user, refreshing once on 401. Null when signed out. Throws AuthError(0) when offline. */
    async me(): Promise<User | null> {
      let r = await call('/api/auth/me', 'GET')
      if (r.status === 401 || r.status === 403) {
        if (!(await this.refresh())) return null
        r = await call('/api/auth/me', 'GET')
        if (r.status === 401 || r.status === 403) return null
      }
      if (r.status < 200 || r.status >= 300) fail(r.status, r.data, 'Could not load your account')
      return r.data as unknown as User
    },

    async logout(): Promise<void> {
      await call('/api/auth/logout', 'POST').catch(() => undefined)
    },
  }
}

export const auth = createAuthClient((o) => Shell.http(o))
