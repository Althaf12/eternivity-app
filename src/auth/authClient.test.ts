import { describe, expect, it, vi } from 'vitest'
import { AuthError, createAuthClient } from './authClient'

type Reply = { status: number; data?: unknown }

function client(replies: Record<string, Reply | Reply[]>) {
  const calls: { url: string; method: string; body?: string }[] = []
  const http = vi.fn(async (o: { url: string; method: 'GET' | 'POST'; body?: string }) => {
    calls.push(o)
    const path = o.url.replace('https://auth.test', '')
    const r = replies[path]
    const reply = Array.isArray(r) ? r.shift()! : r
    if (!reply) throw new Error(`unexpected ${path}`)
    return { status: reply.status, data: reply.data === undefined ? '' : JSON.stringify(reply.data) }
  })
  return { auth: createAuthClient(http, 'https://auth.test'), calls }
}

describe('authClient', () => {
  it('logs in and reports MFA', async () => {
    const { auth, calls } = client({ '/api/auth/login': { status: 200, data: { status: 'MFA_REQUIRED', tempToken: 't1' } } })
    await expect(auth.login('me', 'pw')).resolves.toEqual({ status: 'MFA_REQUIRED', tempToken: 't1' })
    expect(JSON.parse(calls[0].body!)).toEqual({ identifier: 'me', password: 'pw' })
  })

  it('treats a normal login answer as success', async () => {
    const { auth } = client({ '/api/auth/login': { status: 200, data: { message: 'Login successful' } } })
    await expect(auth.login('me', 'pw')).resolves.toEqual({ status: 'SUCCESS' })
  })

  it('surfaces the server message on failure', async () => {
    const { auth } = client({ '/api/auth/login': { status: 401, data: { message: 'Invalid credentials' } } })
    await expect(auth.login('me', 'bad')).rejects.toThrow('Invalid credentials')
  })

  it('refreshes once on 401 and retries /me', async () => {
    const { auth, calls } = client({
      '/api/auth/me': [{ status: 401 }, { status: 200, data: { userId: 'u', username: 'al', email: 'a@b' } }],
      '/api/auth/refresh': { status: 200 },
    })
    await expect(auth.me()).resolves.toMatchObject({ username: 'al' })
    expect(calls.map((c) => c.url.replace('https://auth.test', ''))).toEqual(['/api/auth/me', '/api/auth/refresh', '/api/auth/me'])
  })

  it('returns null when the refresh fails', async () => {
    const { auth } = client({ '/api/auth/me': { status: 401 }, '/api/auth/refresh': { status: 401 } })
    await expect(auth.me()).resolves.toBeNull()
  })

  it('throws AuthError(0) when offline', async () => {
    const auth = createAuthClient(async () => {
      throw new Error('net')
    }, 'https://auth.test')
    const err = await auth.me().catch((e) => e)
    expect(err).toBeInstanceOf(AuthError)
    expect(err.status).toBe(0)
  })
})
