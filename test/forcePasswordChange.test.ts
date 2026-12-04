import { describe, it, expect, vi, afterEach } from 'vitest'
import { createHash } from 'crypto'
import { SignJWT } from 'jose'
import { NextRequest } from 'next/server'
import { Users } from '@/collections/Users'
import { proxy } from '@/proxy'

// An invited person is emailed a temporary password and flagged "must change password". The
// prompt only ever appeared inside Payload's own admin, which visitors never see (it sends them
// to /studio), so they kept the emailed password indefinitely.

const LIVE = 'https://www.tynnellhollinsphotography.com'
const key = (secret: string) => new TextEncoder().encode(createHash('sha256').update(secret).digest('hex').slice(0, 32))
const token = (claims: Record<string, unknown>, secret = 'the-real-secret') =>
  new SignJWT({ id: 7, collection: 'users', ...claims }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('1h').sign(key(secret))

afterEach(() => vi.unstubAllEnvs())

async function visit(path: string, claims?: Record<string, unknown>, secret = 'the-real-secret') {
  vi.stubEnv('PAYLOAD_SECRET', 'the-real-secret')
  const cookie = claims ? `payload-token=${await token(claims, secret)}` : undefined
  return proxy(new NextRequest(`${LIVE}${path}`, cookie ? { headers: { cookie } } : undefined))
}

describe('the sign-in remembers that a new password is owed', () => {
  it('is stored in the sign-in token, so every request can see it', () => {
    const field = Users.fields.find((f) => 'name' in f && f.name === 'mustChangePassword') as { saveToJWT?: boolean }

    expect(field.saveToJWT).toBe(true)
  })
})

describe('a person who still owes a new password', () => {
  const owing = { mustChangePassword: true }

  it.each(['/studio', '/studio-manager', '/builder', '/design', '/site-settings', '/gallery-editor/3', '/photo-library', '/blog-editor', '/availability'])(
    'is sent to set it instead of reaching %s',
    async (path) => {
      const res = await visit(path, owing)

      expect(res.status).toBe(307)
      expect(new URL(res.headers.get('location')!).pathname).toBe('/admin/account')
    },
  )

  // Any route, the list of people, someone else, and a number that only starts like their own.
  it.each(['/api/photos', '/api/users', '/api/users/9', '/api/users/70'])(
    'cannot call %s',
    async (path) => {
      const res = await visit(path, owing)

      expect(res.status).toBe(403)
      expect(await res.json()).toEqual({ error: 'Set your new password first.' })
    },
  )

  it.each(['/admin/account', '/about', '/api/users/me', '/api/users/7', '/api/users/refresh-token', '/api/users/logout', '/api/payload-preferences/nav'])(
    'can still use %s to set it and sign out',
    async (path) => {
      const res = await visit(path, owing)

      expect(res.status).toBe(200)
      expect(res.headers.get('x-middleware-next')).toBe('1')
    },
  )

  it('is held back when Coming Soon is on, too', async () => {
    vi.stubEnv('COMING_SOON', 'true')

    expect((await visit('/studio', owing)).status).toBe(307)
  })
})

describe('everyone else', () => {
  it('reaches the studio and its routes, including with a sign-in made before the flag existed', async () => {
    for (const claims of [{ mustChangePassword: false }, {}]) {
      for (const path of ['/studio', '/api/photos']) {
        const res = await visit(path, claims)
        expect.soft(res.headers.get('x-middleware-next'), path).toBe('1')
      }
    }
  })
})

// The prompt sent mustChangePassword: false itself, so anyone could clear the flag without
// choosing a new password.
describe('clearing the flag', () => {
  const hook = Users.hooks?.beforeChange?.[0] as (args: Record<string, unknown>) => Promise<Record<string, unknown>>
  const owner = { id: 7, role: 'editor' }
  const run = (args: { data: Record<string, unknown>; originalDoc?: Record<string, unknown>; user?: unknown; operation?: string }) =>
    hook({ operation: 'update', originalDoc: { id: 7, mustChangePassword: true }, req: { user: args.user ?? owner }, ...args })

  it('does not happen without a new password', async () => {
    expect((await run({ data: { mustChangePassword: false } })).mustChangePassword).toBe(true)
    expect((await run({ data: { password: '', mustChangePassword: false } })).mustChangePassword).toBe(true)
  })

  it('happens when the owner chooses a new password, whether or not the page says so', async () => {
    expect((await run({ data: { password: 'a-new-personal-one', mustChangePassword: false } })).mustChangePassword).toBe(false)
    expect((await run({ data: { password: 'a-new-personal-one' } })).mustChangePassword).toBe(false)
  })

  it('is left to an admin changing someone else\'s account', async () => {
    const data = await run({ data: { mustChangePassword: false }, user: { id: 1, role: 'admin' } })

    expect(data.mustChangePassword).toBe(false)
  })

  it('applies to an admin\'s own account too', async () => {
    const data = await run({ data: { mustChangePassword: false }, user: { id: 7, role: 'admin' } })

    expect(data.mustChangePassword).toBe(true)
  })

  it('leaves accounts that owe nothing alone', async () => {
    const data = await run({ data: { name: 'Sam' }, originalDoc: { id: 7, mustChangePassword: false } })

    expect(data).toEqual({ name: 'Sam' })
  })

  it('leaves new accounts and code that runs without a person alone', async () => {
    expect(await run({ data: { mustChangePassword: true }, operation: 'create' })).toEqual({ mustChangePassword: true })
    expect(await hook({ operation: 'update', data: { mustChangePassword: false }, originalDoc: { id: 7, mustChangePassword: true }, req: {} })).toEqual({ mustChangePassword: false })
  })
})
