import { describe, it, expect, vi, afterEach } from 'vitest'
import { createHash } from 'crypto'
import { SignJWT } from 'jose'
import { NextRequest } from 'next/server'
import { proxy } from '@/proxy'

// Payload also accepts a sign-in sent in the Authorization header. Only the cookie was checked
// for "must set a new password", so the same sign-in sent as a header walked straight past.

const key = new TextEncoder().encode(createHash('sha256').update('the-real-secret').digest('hex').slice(0, 32))
const token = () =>
  new SignJWT({ id: 7, collection: 'users', mustChangePassword: true }).setProtectedHeader({ alg: 'HS256' }).setExpirationTime('1h').sign(key)

afterEach(() => vi.unstubAllEnvs())

const call = async (path: string, scheme: string) => {
  vi.stubEnv('PAYLOAD_SECRET', 'the-real-secret')
  return proxy(new NextRequest(`https://www.tynnellhollinsphotography.com${path}`, { headers: { authorization: `${scheme} ${await token()}` } }))
}

describe('a sign-in that owes a new password, sent in a header', () => {
  it.each(['JWT', 'Bearer'])('is refused like the cookie is (%s)', async (scheme) => {
    expect((await call('/api/photos', scheme)).status).toBe(403)
    expect((await call('/studio', scheme)).status).toBe(307)
  })

  it('can still reach its own account to set the password', async () => {
    expect((await call('/api/users/7', 'JWT')).headers.get('x-middleware-next')).toBe('1')
  })
})
