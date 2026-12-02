import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import { jwtVerify } from 'jose'
import { JWTAuthentication } from 'payload'

const findMock = vi.fn()
const updateOneMock = vi.fn()

vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('payload', async (importOriginal) => ({
  ...(await importOriginal<typeof import('payload')>()),
  getPayload: async () => ({ find: findMock, db: { updateOne: updateOneMock }, secret: 'a'.repeat(32) }),
}))

const { GET } = await import('./route')

const env = { ...process.env }
const fetchMock = vi.fn()

// Google's token endpoint, then its tokeninfo endpoint.
function google({ email = 'someone.new@gmail.com', verified = 'true', aud = 'client-id' } = {}) {
  fetchMock.mockImplementation(async (url: string) => {
    if (url.startsWith('https://oauth2.googleapis.com/tokeninfo')) {
      return { ok: true, json: async () => ({ email, email_verified: verified, aud }) }
    }
    return { ok: true, json: async () => ({ id_token: 'id-token' }) }
  })
}

function callback({ state = 'state-1', cookie = 'state-1' } = {}) {
  return new NextRequest(`https://www.tynnellhollinsphotography.com/api/auth/google/callback?code=c&state=${state}`, {
    headers: cookie ? { cookie: `google_oauth_state=${cookie}` } : {},
  })
}

function ssoError(res: Response) {
  return new URL(res.headers.get('location')!).searchParams.get('sso_error')
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal('fetch', fetchMock)
  process.env.GOOGLE_CLIENT_ID = 'client-id'
  process.env.GOOGLE_CLIENT_SECRET = 'secret'
  delete process.env.APP_URL
  findMock.mockResolvedValue({ docs: [] })
  updateOneMock.mockResolvedValue({})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  process.env = { ...env }
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('GET /api/auth/google/callback', () => {
  it('signs in any existing user whose verified Google email matches, with no hard-coded list', async () => {
    google({ email: 'someone.new@gmail.com' })
    findMock.mockResolvedValue({ docs: [{ id: 7, email: 'someone.new@gmail.com', role: 'editor' }] })

    const res = await GET(callback())

    expect(res.headers.get('location')).toBe('https://www.tynnellhollinsphotography.com/admin')
    expect(res.cookies.get('payload-token')?.value).toBeTruthy()
    expect(updateOneMock).toHaveBeenCalledWith(expect.objectContaining({ id: 7, collection: 'users' }))
  })

  it('issues a token Payload accepts: signed with its secret, for that user, tied to the new session', async () => {
    google({ email: 'someone.new@gmail.com' })
    findMock.mockResolvedValue({ docs: [{ id: 7, email: 'someone.new@gmail.com', role: 'editor' }] })

    const res = await GET(callback())

    const token = res.cookies.get('payload-token')!.value
    const { payload: claims } = await jwtVerify(token, new TextEncoder().encode('a'.repeat(32)))
    const sessions = updateOneMock.mock.calls[0][0].data.sessions as { id: string }[]
    expect(claims).toMatchObject({ id: 7, collection: 'users', email: 'someone.new@gmail.com' })
    expect(sessions.map((s) => s.id)).toContain(claims.sid)
  })

  // A good signature is not enough: Payload also refuses tokens that lack its own header
  // marker, so the token is put through Payload's real sign-in check.
  it('issues a token the CMS itself accepts as signed in', async () => {
    google({ email: 'someone.new@gmail.com' })
    findMock.mockResolvedValue({ docs: [{ id: 7, email: 'someone.new@gmail.com', role: 'editor' }] })

    const res = await GET(callback())
    const token = res.cookies.get('payload-token')!.value
    const sessions = updateOneMock.mock.calls[0][0].data.sessions

    const cms = {
      secret: 'a'.repeat(32),
      config: { auth: { jwtOrder: ['JWT'] }, csrf: [], cookiePrefix: 'payload', admin: {} },
      collections: { users: { config: { slug: 'users', auth: { useSessions: true } } } },
      findByID: async () => ({ id: 7, email: 'someone.new@gmail.com', sessions }),
    }
    const { user } = await JWTAuthentication({
      headers: new Headers({ Authorization: `JWT ${token}`, DisableAutologin: 'true' }),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      payload: cms as any,
    })

    expect(user?.id).toBe(7)
  })

  it('keeps the user\'s other live sessions and drops expired ones', async () => {
    google({ email: 'someone.new@gmail.com' })
    const live = { id: 'live', createdAt: new Date(), expiresAt: new Date(Date.now() + 60_000) }
    const expired = { id: 'old', createdAt: new Date(0), expiresAt: new Date(Date.now() - 60_000) }
    findMock.mockResolvedValue({ docs: [{ id: 7, email: 'someone.new@gmail.com', sessions: [live, expired] }] })

    await GET(callback())

    const ids = (updateOneMock.mock.calls[0][0].data.sessions as { id: string }[]).map((s) => s.id)
    expect(ids).toContain('live')
    expect(ids).not.toContain('old')
    expect(ids).toHaveLength(2)
  })

  it('reports a failed code exchange with Google', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ error: 'invalid_grant' }) })

    const res = await GET(callback())

    expect(ssoError(res)).toBe('token_exchange_failed')
    expect(findMock).not.toHaveBeenCalled()
  })

  it('logs only the error word from Google when the exchange fails, never the whole reply', async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ error: 'invalid_grant', access_token: 'very-secret' }) })

    await GET(callback())

    const logged = JSON.stringify(vi.mocked(console.error).mock.calls)
    expect(logged).toContain('invalid_grant')
    expect(logged).not.toContain('very-secret')
  })

  it('records a Google sign-in', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    google()
    findMock.mockResolvedValue({ docs: [{ id: 7, email: 'someone.new@gmail.com' }] })

    await GET(callback())

    expect(warn).toHaveBeenCalledWith('[security] {"event":"signed-in","userId":7,"ip":"unknown","via":"google"}')
  })

  it('turns away a token Google will not vouch for', async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.startsWith('https://oauth2.googleapis.com/tokeninfo')
        // An error reply is refused on its status alone, even if its body looks valid.
        ? { ok: false, json: async () => ({ email: 'someone.new@gmail.com', email_verified: 'true', aud: 'client-id' }) }
        : { ok: true, json: async () => ({ id_token: 'id-token' }) })

    const res = await GET(callback())

    expect(ssoError(res)).toBe('invalid_token')
    expect(findMock).not.toHaveBeenCalled()
  })

  it('turns away a verified token that carries no email', async () => {
    google({ email: '' })

    const res = await GET(callback())

    expect(ssoError(res)).toBe('invalid_token')
    expect(findMock).not.toHaveBeenCalled()
  })

  it('reports an unexpected failure without signing anyone in', async () => {
    google({ email: 'someone.new@gmail.com' })
    findMock.mockResolvedValue({ docs: [{ id: 7, email: 'someone.new@gmail.com' }] })
    updateOneMock.mockRejectedValue(new Error('db down'))

    const res = await GET(callback())

    expect(ssoError(res)).toBe('server_error')
    expect(res.cookies.get('payload-token')).toBeUndefined()
  })

  it('looks the user up by the lower-cased email, however Google capitalises it', async () => {
    google({ email: 'Hello@TynnellHollinsPhotography.com' })
    findMock.mockResolvedValue({ docs: [{ id: 1, email: 'hello@tynnellhollinsphotography.com', role: 'admin' }] })

    const res = await GET(callback())

    expect(res.cookies.get('payload-token')?.value).toBeTruthy()
    expect(findMock).toHaveBeenCalledWith(expect.objectContaining({
      collection: 'users',
      where: { email: { equals: 'hello@tynnellhollinsphotography.com' } },
    }))
  })

  it('turns away a Google account that has no user on the site', async () => {
    google({ email: 'stranger@gmail.com' })

    const res = await GET(callback())

    expect(ssoError(res)).toBe('user_not_found')
    expect(res.cookies.get('payload-token')).toBeUndefined()
    expect(updateOneMock).not.toHaveBeenCalled()
  })

  it('turns away an email Google has not verified, without looking for a user', async () => {
    google({ verified: 'false' })

    const res = await GET(callback())

    expect(ssoError(res)).toBe('invalid_token')
    expect(findMock).not.toHaveBeenCalled()
  })

  it('turns away a token issued to a different app', async () => {
    google({ aud: 'someone-elses-client' })

    const res = await GET(callback())

    expect(ssoError(res)).toBe('invalid_token')
    expect(findMock).not.toHaveBeenCalled()
  })

  it.each([
    ['the state does not match', { state: 'state-1', cookie: 'other' }],
    ['the state cookie is missing', { state: 'state-1', cookie: '' }],
  ])('sends a plain "interrupted" error the login page understands when %s', async (_, request) => {
    google()

    const res = await GET(callback(request))

    expect(ssoError(res)).toBe('invalid_state')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('GET /api/auth/google/callback session length', () => {
  it('keeps a Google sign-in for a week, in the token, the cookie and the stored session', async () => {
    const WEEK = 60 * 60 * 24 * 7
    google({ email: 'someone.new@gmail.com' })
    findMock.mockResolvedValue({ docs: [{ id: 7, email: 'someone.new@gmail.com', role: 'editor' }] })

    const before = Date.now()
    const res = await GET(callback())

    const cookie = res.cookies.get('payload-token')!
    const { payload: claims } = await jwtVerify(cookie.value, new TextEncoder().encode('a'.repeat(32)))
    const [session] = updateOneMock.mock.calls[0][0].data.sessions as { expiresAt: Date }[]
    expect(claims.exp! - claims.iat!).toBe(WEEK)
    expect(cookie.maxAge).toBe(WEEK)
    expect(session.expiresAt.getTime() - before).toBeGreaterThanOrEqual(WEEK * 1000)
  })
})
