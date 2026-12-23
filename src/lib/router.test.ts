import { describe, expect, it } from 'vitest'
import { href, parseHash } from './router'
import { isTrustedReturn } from './session'

describe('router', () => {
  it('parses routes and params', () => {
    expect(parseHash('#/sign-in?return=https%3A%2F%2Ftasks.eternivity.com%2F').params.get('return')).toBe('https://tasks.eternivity.com/')
    expect(parseHash('#/').route).toBe('home')
    expect(parseHash('').route).toBe('home')
    expect(parseHash('#/nope').route).toBe('home')
    expect(parseHash('#/settings').route).toBe('settings')
  })

  it('builds hrefs', () => {
    expect(href('home')).toBe('#/')
    expect(href('mfa', { token: 'a b' })).toBe('#/mfa?token=a+b')
  })
})

describe('isTrustedReturn', () => {
  it.each([
    ['https://tasks.eternivity.com/tasks/1', true],
    ['https://eternivity.com/profile', true],
    ['https://app.eternivity.com/#/', false],
    ['https://evil.com/', false],
    ['http://tasks.eternivity.com/', false],
    ['javascript:alert(1)', false],
    [null, false],
  ])('%s -> %s', (url, expected) => {
    expect(isTrustedReturn(url)).toBe(expected)
  })
})
