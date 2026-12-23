import { describe, expect, it } from 'vitest'
import defaultRegistry from './defaultRegistry.json'
import { compareVersions, isTrustedUrl, parseRegistry, tilesFor } from './schema'

const app = (over: Record<string, unknown> = {}) => ({
  id: 'tasks',
  serviceCode: 'TaskReminder',
  name: 'Task Reminder',
  summary: 's',
  url: 'https://tasks.eternivity.com/',
  color: '#2bb3a0',
  minShellVersion: '1.0.0',
  ...over,
})
const doc = (apps: unknown[], over: Record<string, unknown> = {}) => ({ schemaVersion: 1, minSupportedShellVersion: '1.0.0', apps, ...over })

describe('isTrustedUrl', () => {
  it.each([
    ['https://eternivity.com/', true],
    ['https://tasks.eternivity.com/x?y=1', true],
    ['http://tasks.eternivity.com/', false],
    ['https://evil.com/', false],
    ['https://eternivity.com.evil.com/', false],
    ['https://evileternivity.com/', false],
    ['https://a.b.eternivity.com/', false],
    ['https://tasks.eternivity.com:8443/', false],
    ['https://user@tasks.eternivity.com/', false],
    ['javascript:alert(1)', false],
    ['not a url', false],
  ])('%s -> %s', (url, expected) => {
    expect(isTrustedUrl(url)).toBe(expected)
  })
})

describe('compareVersions', () => {
  it('compares numerically', () => {
    expect(compareVersions('1.10.0', '1.9.0')).toBe(1)
    expect(compareVersions('1.0', '1.0.0')).toBe(0)
    expect(compareVersions('0.9.9', '1.0.0')).toBe(-1)
  })
})

describe('parseRegistry', () => {
  it('accepts the bundled registry with all four apps', () => {
    const r = parseRegistry(defaultRegistry)
    expect(r?.apps.map((a) => a.id)).toEqual(['expense-tracker', 'password-vault', 'cricket-scorer', 'task-reminder'])
    expect(r?.apps.find((a) => a.id === 'password-vault')?.secureScreen).toBe(true)
  })

  it('drops apps outside eternivity.com, bad ids and duplicates; ignores unknown fields', () => {
    const r = parseRegistry(
      doc([
        app(),
        app({ id: 'evil', url: 'https://evil.com/' }),
        app({ id: 'sneaky', url: 'https://eternivity.com.evil.com/' }),
        app({ id: 'plain', url: 'http://plain.eternivity.com/' }),
        app({ id: 'Bad Id' }),
        app({ url: 'https://other.eternivity.com/' }),
        app({ id: 'extra', futureField: { x: 1 } }),
      ]),
    )
    expect(r?.apps.map((a) => a.id)).toEqual(['tasks', 'extra'])
  })

  it('rejects a newer schema version and non-objects', () => {
    expect(parseRegistry(doc([app()], { schemaVersion: 2 }))).toBeNull()
    expect(parseRegistry(null)).toBeNull()
    expect(parseRegistry({ schemaVersion: 1 })).toBeNull()
  })

  it('cleans optional fields', () => {
    const r = parseRegistry(doc([app({ icon: 'https://evil.com/i.svg', color: 'red', status: 'weird' })]))!
    expect(r.apps[0].icon).toBeUndefined()
    expect(r.apps[0].color).toBe('#d4a55a')
    expect(r.apps[0].status).toBe('live')
  })
})

describe('tilesFor', () => {
  const r = parseRegistry(
    doc([app(), app({ id: 'vault', serviceCode: 'PasswordVault' }), app({ id: 'hidden', status: 'hidden' }), app({ id: 'new', serviceCode: 'TaskReminder', minShellVersion: '2.0.0' })]),
  )!

  it('shows subscribed, non-hidden apps and flags ones needing a newer shell', () => {
    const tiles = tilesFor(r, { TaskReminder: { status: 'Active' }, PasswordVault: { status: 'Cancelled' } }, '1.0.0')
    expect(tiles.map((t) => [t.id, t.needsUpdate])).toEqual([
      ['tasks', false],
      ['new', true],
    ])
  })

  it('shows every visible app when the account lists no services', () => {
    expect(tilesFor(r, undefined, '1.0.0').map((t) => t.id)).toEqual(['tasks', 'vault', 'new'])
  })
})
