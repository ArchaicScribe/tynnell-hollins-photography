import { describe, it, expect, vi, afterEach } from 'vitest'
import { EventEmitter } from 'node:events'
import { Client } from 'pg'
import { verifiedConnectionString, watchIdleConnections } from './database'

afterEach(() => vi.restoreAllMocks())

// What Neon's closing of an idle connection looks like when the pool passes it on.
const closedByHost = () =>
  Object.assign(new Error('terminating connection due to administrator command'), { code: '57P01', client: { secretKey: 12345 } })

describe('the database connection stays encrypted to the right server', () => {
  const address = 'postgresql://studio:p%40ss@db.example.test/studio?sslmode=require&channel_binding=require'

  // pg 9 will read "require" as "encrypt, but accept any certificate".
  it('still checks the certificate under the rules of the next pg release', () => {
    // uselibpqcompat asks today's pg to read the address the way pg 9 will.
    const next = new Client({ connectionString: `${verifiedConnectionString(address)}&uselibpqcompat=true` })

    expect((next as unknown as { ssl: unknown }).ssl).toEqual({})
  })

  it('changes only that setting, and leaves a local database alone', () => {
    expect(verifiedConnectionString(address)).toBe(address.replace('sslmode=require', 'sslmode=verify-full'))
    expect(verifiedConnectionString('postgres://localhost:5432/studio')).toBe('postgres://localhost:5432/studio')
    expect(verifiedConnectionString('postgres://localhost/studio?sslmode=disable')).toBe('postgres://localhost/studio?sslmode=disable')
  })
})

describe('running the site on a developer machine', () => {
  // The local settings point at the live database. Payload otherwise reshapes whatever database
  // it is run against outside production, dropping columns the code does not know about.
  it('leaves the tables as they are', async () => {
    const config = await (await import('@payload-config')).default

    expect((config.db.init({ payload: {} as never }) as unknown as { push?: boolean }).push).toBe(false)
  }, 90_000)
})

describe('the database host closing an idle connection', () => {
  it('is noted in one line, not left as an uncaught error', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const pool = new EventEmitter()
    watchIdleConnections(pool)

    expect(() => pool.emit('error', closedByHost())).not.toThrow()
    expect(warn.mock.calls).toEqual([['[database] idle connection closed (57P01): terminating connection due to administrator command']])
  })

  it('is watched for by the real configuration', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const config = await (await import('@payload-config')).default
    const pool = new EventEmitter()
    await config.onInit?.({ db: { pool } } as never)

    expect(() => pool.emit('error', closedByHost())).not.toThrow()
    // Loading the whole configuration takes a few seconds alone, far longer with every file running.
  }, 90_000)
})
