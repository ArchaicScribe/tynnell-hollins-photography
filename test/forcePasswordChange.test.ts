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

  it.each(['/api/photos', '/api/galleries/1', '/api/builder/save', '/api/design/save', '/api/upload-presign', '/api/admin/invite-user', '/api/users', '/api/users/9', '/api/users/70'])(
    'cannot call %s',
    async (path) => {
      const res = await visit(path, owing)

      expect(res.status).toBe(403)
      expect(await res.json()).toEqual({ error: 'Set your new password first.' })
    },
  )

  it.each(['/admin/account', '/admin/logout', '/api/users/me', '/api/users/7', '/api/users/refresh-token', '/api/users/logout', '/api/payload-preferences/nav'])(
    'can still use %s to set it and sign out',
    async (path) => {
      const res = await visit(path, owing)

      expect(res.status).toBe(200)
      expect(res.headers.get('x-middleware-next')).toBe('1')
    },
  )

  it('can still look at the public site', async () => {
    expect((await visit('/about', owing)).headers.get('x-middleware-next')).toBe('1')
  })

  it('is held back even when the site is open to everyone', async () => {
    vi.stubEnv('COMING_SOON', 'false')

    expect((await visit('/studio', owing)).status).toBe(307)
  })

  it('is held back when Coming Soon is on, too', async () => {
    vi.stubEnv('COMING_SOON', 'true')

    expect((await visit('/studio', owing)).status).toBe(307)
  })
})

describe('everyone else', () => {
  it('reaches the studio and its routes once the password is set', async () => {
    for (const path of ['/studio', '/api/photos', '/builder']) {
      const res = await visit(path, { mustChangePassword: false })
      expect(res.headers.get('x-middleware-next'), path).toBe('1')
    }
  })

  it('is not affected by a sign-in made before the flag existed', async () => {
    expect((await visit('/studio', {})).headers.get('x-middleware-next')).toBe('1')
  })

  it('is not affected by a flag in a token signed with another key', async () => {
    expect((await visit('/studio', { mustChangePassword: true }, 'someone-elses')).headers.get('x-middleware-next')).toBe('1')
  })

  it('is not asked anything when signed out', async () => {
    expect((await visit('/studio')).headers.get('x-middleware-next')).toBe('1')
  })
})

// The prompt sent mustChangePassword: false itself, so anyone could clear the flag without
// choosing a new password.
describe('clearing the flag', () => {
  const hook = Users.hooks?.beforeChange?.[0] as (args: Record<string, unknown>) => Record<string, unknown>
  const owner = { id: 7, role: 'editor' }
  const run = (args: { data: Record<string, unknown>; originalDoc?: Record<string, unknown>; user?: unknown; operation?: string }) =>
    hook({ operation: 'update', originalDoc: { id: 7, mustChangePassword: true }, req: { user: args.user ?? owner }, ...args })

  it('is registered', () => {
    expect(typeof hook).toBe('function')
  })

  it('does not happen when the owner only asks for it', () => {
    expect(run({ data: { mustChangePassword: false } }).mustChangePassword).toBe(true)
  })

  it('does not happen with an empty password', () => {
    expect(run({ data: { password: '', mustChangePassword: false } }).mustChangePassword).toBe(true)
  })

  it('happens when the owner chooses a new password', () => {
    expect(run({ data: { password: 'a-new-personal-one', mustChangePassword: false } }).mustChangePassword).toBe(false)
  })

  it('happens even if the page forgot to say so', () => {
    expect(run({ data: { password: 'a-new-personal-one' } }).mustChangePassword).toBe(false)
  })

  it('is left to an admin changing someone else\'s account', () => {
    const data = run({ data: { mustChangePassword: false }, user: { id: 1, role: 'admin' } })

    expect(data.mustChangePassword).toBe(false)
  })

  it('applies to an admin\'s own account too', () => {
    const data = run({ data: { mustChangePassword: false }, user: { id: 7, role: 'admin' } })

    expect(data.mustChangePassword).toBe(true)
  })

  it('leaves accounts that owe nothing alone', () => {
    const data = run({ data: { name: 'Sam' }, originalDoc: { id: 7, mustChangePassword: false } })

    expect(data).toEqual({ name: 'Sam' })
  })

  it('leaves new accounts and code that runs without a person alone', () => {
    expect(run({ data: { mustChangePassword: true }, operation: 'create' })).toEqual({ mustChangePassword: true })
    expect(hook({ operation: 'update', data: { mustChangePassword: false }, originalDoc: { id: 7, mustChangePassword: true }, req: {} })).toEqual({ mustChangePassword: false })
  })
})
