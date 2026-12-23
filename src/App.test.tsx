import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { HttpResult } from './native/shell'

const http = vi.hoisted(() => vi.fn<(o: { url: string }) => Promise<HttpResult>>())
vi.mock('./native/shell', async (original) => {
  const real = await original<typeof import('./native/shell')>()
  return { ...real, Shell: { ...real.Shell, http } }
})
vi.mock('./pages/Welcome/stage/Stage', () => ({ default: () => null }))

import App from './App'

const me = { userId: '1', username: 'asha', email: 'a@example.com' }
const answer = (status: number, data: unknown = {}) => http.mockImplementation(async ({ url }) =>
  url.includes('/api/auth/me') ? { status, data: JSON.stringify(data) } : { status: 401, data: '{}' })

beforeEach(() => {
  location.hash = '#/'
  localStorage.clear()
  sessionStorage.clear()
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo
  window.matchMedia ??= (() => ({ matches: false })) as unknown as typeof window.matchMedia
})
afterEach(cleanup)

const welcome = () => screen.findByRole('heading', { name: /One free account/ })

describe('welcome page', () => {
  it('greets people who are not signed in, with the way to the app’s own screens', async () => {
    answer(401)
    render(<App />)
    await welcome()
    expect(screen.getAllByRole('link', { name: 'Sign in' })[0].getAttribute('href')).toBe('#/sign-in')
    for (const a of screen.getAllByRole('link', { name: 'Create a free account' })) expect(a.getAttribute('href')).toBe('#/register')
    expect(document.documentElement.classList.contains('site')).toBe(true)
  })

  it('works with no connection', async () => {
    http.mockRejectedValue(new Error('offline'))
    render(<App />)
    await welcome()
    await waitFor(() => expect(http).toHaveBeenCalled())
    await welcome()
  })

  it('is skipped by people who are signed in', async () => {
    localStorage.setItem('CapacitorStorage.user.v1', JSON.stringify(me))
    answer(200, me)
    render(<App />)
    await screen.findByRole('heading', { name: 'Your apps' })
    expect(screen.queryByText(/One free account/)).toBeNull()
    expect(document.documentElement.classList.contains('site')).toBe(false)
  })

  it('gives way to the sign-in screen and leaves the launcher’s look intact', async () => {
    answer(401)
    render(<App />)
    await welcome()
    location.hash = '#/sign-in'
    await screen.findByRole('heading', { name: 'Welcome back' })
    expect(document.documentElement.classList.contains('site')).toBe(false)
  })
})
