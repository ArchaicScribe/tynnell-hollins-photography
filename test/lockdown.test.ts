import { describe, it, expect, vi, afterEach } from 'vitest'
import { createHash } from 'crypto'
import { SignJWT } from 'jose'
import { NextRequest } from 'next/server'
import { extractJWT } from '../node_modules/payload/dist/auth/extractJWT.js'
import { Users } from '@/collections/Users'
import { trustedOrigins } from '@/app/lib/siteOrigins'
import { proxy } from '@/proxy'

const auth = Users.auth as {
  cookies?: { secure?: boolean; sameSite?: string }
  forgotPassword?: { minRequestInterval?: number; generateEmailHTML?: (args: { token: string }) => string | Promise<string> }
}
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

  // Someone locked out can only get back in through this link.
  it('emails a reset link to the reset screen on the live site', async () => {
    const html = await auth.forgotPassword?.generateEmailHTML?.({ token: 'abc123' })

    expect(html).toContain(`href="${LIVE}/admin/reset/abc123"`)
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

  // `from` is what the browser says started the visit: 'none' is a typed address or a bookmark,
  // 'cross-site' a link from somewhere else, 'same-origin' a click inside the studio or the site.
  async function visit(path: string, cookie?: string, from?: string) {
    vi.stubEnv('COMING_SOON', 'true')
    vi.stubEnv('PAYLOAD_SECRET', 'the-real-secret')
    const headers = new Headers()
    if (cookie) headers.set('cookie', `payload-token=${cookie}`)
    if (from) headers.set('sec-fetch-site', from)
    const res = await proxy(new NextRequest(`${LIVE}${path}`, { headers }))
    const shown = res.headers.get('x-middleware-rewrite')
    if (!shown) return 'site'
    return shown.endsWith('/coming-soon') ? 'curtain' : new URL(shown).pathname
  }

  it('lets a signed-in person see the site', async () => {
    expect(await visit('/about', await token('the-real-secret'))).toBe('site')
  })

  // The studio must see at the front address what a customer sees, signed in or not.
  it.each(['none', 'cross-site', undefined])('shows a signed-in person the landing page at the front address (%s)', async (from) => {
    expect(await visit('/', await token('the-real-secret'), from)).toBe('curtain')
  })

  it('still shows the real home page to a signed-in person clicking through from the studio', async () => {
    expect(await visit('/', await token('the-real-secret'), 'same-origin')).toBe('site')
  })

  it('does not open the home page to a visitor who is only clicking around', async () => {
    expect(await visit('/', undefined, 'same-origin')).toBe('curtain')
  })

  it.each([
    ['no cookie', async () => undefined],
    ['a made-up cookie', async () => 'anything'],
    ['a cookie signed with another key', async () => token('someone-elses')],
    ['an expired sign-in', async () => token('the-real-secret', '-1h')],
  ])('keeps the curtain for %s', async (_what, cookie) => {
    expect(await visit('/about', await cookie())).toBe('curtain')
  })

  it.each(['/admin/login', '/studio', '/studio-manager', '/builder/home', '/blog-editor', '/api/coming-soon-inquiry', '/api/webhooks/stripe', '/coming-soon', '/manifest.webmanifest'])(
    'still lets %s through',
    async (path) => {
      expect(await visit(path)).toBe('site')
    },
  )

  // Before launch a visitor gets the landing page and its inquiry form, nothing more.
  // The last three only start with the name of an open folder.
  // The link Tynnell emails a client. It gets the album screen on its own, never the website.
  it('gives a client following their gallery link the bare gallery screen', async () => {
    expect(await visit('/portfolio/the-smiths')).toBe('/private-gallery/the-smiths')
    expect(await visit('/portfolio/the-smiths', await token('the-real-secret'))).toBe('site')
  })

  it.each(['/book', '/book/success', '/book/cancel', '/bookkeeping', '/studio-tips', '/availability-calendar', '/portfolio', '/portfolio/the-smiths/more'])('keeps the curtain on %s', async (path) => {
    expect(await visit(path)).toBe('curtain')
  })

  it('takes no payments from visitors, but lets a signed-in person try booking', async () => {
    vi.stubEnv('COMING_SOON', 'true')
    vi.stubEnv('PAYLOAD_SECRET', 'the-real-secret')
    const checkout = (cookie?: string) =>
      proxy(new NextRequest(`${LIVE}/api/checkout`, { method: 'POST', headers: cookie ? { cookie: `payload-token=${cookie}` } : {} }))

    expect((await checkout()).status).toBe(403)
    expect((await checkout(await token('the-real-secret'))).status).toBe(200)
    expect(await visit('/book', await token('the-real-secret'))).toBe('site')
  })

  // Links to the landing page get shared before launch and outlive it.
  it('sends an old link to the landing page to the home page once the site is open', async () => {
    vi.stubEnv('COMING_SOON', 'false')
    const res = await proxy(new NextRequest(`${LIVE}/coming-soon`))

    expect(res.headers.get('location')).toBe(`${LIVE}/`)
    // Temporary, so browsers ask again if the landing page ever comes back.
    expect(res.status).toBe(307)
  })
})
