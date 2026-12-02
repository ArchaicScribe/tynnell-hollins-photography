import { describe, it, expect, vi, afterEach } from 'vitest'
import { createHash } from 'crypto'
import { SignJWT } from 'jose'
import { NextRequest } from 'next/server'
import { extractJWT } from '../node_modules/payload/dist/auth/extractJWT.js'
import { Users } from '@/collections/Users'
import { trustedOrigins } from '@/app/lib/siteOrigins'
import { proxy } from '@/proxy'

const auth = Users.auth as { cookies?: { secure?: boolean; sameSite?: string }; forgotPassword?: { minRequestInterval?: number } }
const LIVE = 'https://www.tynnellhollinsphotography.com'

afterEach(() => vi.unstubAllEnvs())

describe('the sign-in cookie', () => {
  it('is only sent over https on the live site, and not with other sites\' requests', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.resetModules()
    const { Users: live } = await import('@/collections/Users')

    expect((live.auth as typeof auth).cookies).toEqual({ secure: true, sameSite: 'Lax' })
  })

  it('still works on a local development server', () => {
    expect(auth.cookies?.secure).toBe(false)
  })

  // Anyone can ask for a reset email to any address.
  it('does not let reset emails be asked for over and over', () => {
    expect(auth.forgotPassword?.minRequestInterval).toBeGreaterThanOrEqual(5 * 60 * 1000)
  })
})

// With no list, Payload accepted the cookie from any origin, including other addresses on
// our own domain.
describe('who the sign-in cookie is accepted from', () => {
  const accepted = (origin: string, env: Record<string, string | undefined> = { VERCEL: '1' }) =>
    extractJWT({
      headers: new Headers({ cookie: 'payload-token=abc', origin }),
      method: 'POST',
      payload: { config: { csrf: trustedOrigins(env), cookiePrefix: 'payload', auth: { jwtOrder: ['cookie'] } } },
    } as never)

  it.each([LIVE, 'https://tynnellhollinsphotography.com'])('accepts the live site at %s', (origin) => {
    expect(accepted(origin)).toBe('abc')
  })

  it('accepts a preview deployment on its own addresses', () => {
    const env = { VERCEL: '1', VERCEL_URL: 'site-abc.vercel.app', VERCEL_BRANCH_URL: 'site-git-branch.vercel.app' }

    expect(accepted('https://site-abc.vercel.app', env)).toBe('abc')
    expect(accepted('https://site-git-branch.vercel.app', env)).toBe('abc')
  })

  it('accepts a local server, but not on the deployed site', () => {
    expect(accepted('http://localhost:3000', {})).toBe('abc')
    expect(accepted('http://localhost:3000')).toBeNull()
  })

  // A page load or a read from our own pages carries no Origin header.
  it.each([
    ['a read from our own page', { 'sec-fetch-site': 'same-origin' }],
    ['a typed address', { 'sec-fetch-site': 'none' }],
    ['a link from an email or another site', { 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' }],
  ])('keeps %s signed in', (_what, sent) => {
    const token = extractJWT({
      headers: new Headers({ cookie: 'payload-token=abc', ...sent }),
      payload: { config: { csrf: trustedOrigins({ VERCEL: '1' }), cookiePrefix: 'payload', auth: { jwtOrder: ['cookie'] } } },
    } as never)

    expect(token).toBe('abc')
  })

  it.each(['https://example.com','https://media.tynnellhollinsphotography.com', 'https://someone-else.vercel.app', 'null'])('refuses %s', (origin) => {
    expect(accepted(origin)).toBeNull()
  })
})

// The pre-launch curtain opened for anyone who made up a cookie of the right name.
describe('Coming Soon', () => {
  const key = (secret: string) => new TextEncoder().encode(createHash('sha256').update(secret).digest('hex').slice(0, 32))
  const token = (secret: string, expires = '1h') =>
    new SignJWT({ id: 1, collection: 'users' }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime(expires).sign(key(secret))

  async function visit(path: string, cookie?: string) {
    vi.stubEnv('COMING_SOON', 'true')
    vi.stubEnv('PAYLOAD_SECRET', 'the-real-secret')
    const res = await proxy(new NextRequest(`${LIVE}${path}`, cookie ? { headers: { cookie: `payload-token=${cookie}` } } : undefined))
    return res.headers.get('x-middleware-rewrite')?.endsWith('/coming-soon') ? 'curtain' : 'site'
  }

  it('lets a signed-in person see the site', async () => {
    expect(await visit('/about', await token('the-real-secret'))).toBe('site')
  })

  it.each([
    ['no cookie', async () => undefined],
    ['a made-up cookie', async () => 'anything'],
    ['a cookie signed with another key', async () => token('someone-elses')],
    ['an expired sign-in', async () => token('the-real-secret', '-1h')],
  ])('keeps the curtain for %s', async (_what, cookie) => {
    expect(await visit('/about', await cookie())).toBe('curtain')
  })

  it('still lets the sign-in page and the studio through', async () => {
    expect(await visit('/admin/login')).toBe('site')
    expect(await visit('/studio')).toBe('site')
  })
})
