import { beforeEach, describe, expect, it, vi } from 'vitest'
import { returnToApp } from './returnTo'

describe('returnToApp', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.stubGlobal('location', { ...window.location, replace: vi.fn() })
  })

  it('returns to a trusted app once, then refuses to loop within 15 seconds', () => {
    const url = 'https://tasks.eternivity.com/x'
    expect(returnToApp(url, 1000)).toBe(true)
    expect(location.replace).toHaveBeenCalledWith(url)
    expect(returnToApp(url, 5000)).toBe(false)
    expect(returnToApp(url, 20000)).toBe(true)
  })

  it('ignores untrusted targets', () => {
    expect(returnToApp('https://evil.com/', 1)).toBe(false)
    expect(location.replace).not.toHaveBeenCalled()
  })
})
