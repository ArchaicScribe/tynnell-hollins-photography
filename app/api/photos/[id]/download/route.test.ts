import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { NextRequest } from 'next/server'
import bcrypt from 'bcryptjs'
import { fakeDownloadsTable } from '@/test/fakeDownloadsTable'

process.env.PAYLOAD_SECRET = 'test-secret'

const findMock = vi.fn()
const findByIDMock = vi.fn()
const safeLimitMock = vi.fn()
const authMock = vi.fn()
const downloads = fakeDownloadsTable()

// Cookies the simulated browser sends with the download request.
let requestCookies: Record<string, string> = {}

vi.mock('payload', () => ({
  getPayload: vi.fn(async () => ({ find: findMock, findByID: findByIDMock, auth: authMock, db: { pool: downloads.pool } })),
}))

vi.mock('@payload-config', () => ({ default: {} }))

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (name in requestCookies ? { name, value: requestCookies[name] } : undefined),
  }),
}))

vi.mock('@upstash/redis', () => ({ Redis: { fromEnv: () => ({}) } }))
vi.mock('@upstash/ratelimit', () => ({
  Ratelimit: class {
    static slidingWindow() { return {} }
  },
}))
vi.mock('@/app/lib/ratelimit', () => ({
  getClientIp: vi.fn().mockReturnValue('127.0.0.1'),
  safeLimit: (...args: unknown[]) => safeLimitMock(...args),
  strictLimit: (...args: unknown[]) => safeLimitMock(...args),
}))

// TYN-11: the private bucket that holds full-resolution originals.
const privateGet = vi.fn()
vi.mock('@/app/lib/privateOriginals', () => ({
  r2OriginalsStore: () => ({ get: privateGet, put: vi.fn(), delete: vi.fn() }),
}))

const { GET: download } = await import('./route')
const { POST: galleryAuth } = await import('@/app/api/gallery-auth/route')

const SLUG = 'smith-wedding'
const PASSWORD = 'correct horse'
const PASSWORD_HASH = bcrypt.hashSync(PASSWORD, 4)
const PHOTO_ID = 42

function protectedGallery(overrides: Record<string, unknown> = {}) {
  return {
    slug: SLUG,
    status: 'published',
    allowDownload: true,
    isPasswordProtected: true,
    password: PASSWORD_HASH,
    expiresAt: null,
    photos: [{ photo: PHOTO_ID }],
    ...overrides,
  }
}

// RFC 6265 section 5.1.4 path-match: what a browser uses to decide whether a
// cookie goes out with a request.
function pathMatches(requestPath: string, cookiePath: string): boolean {
  if (requestPath === cookiePath) return true
  if (!requestPath.startsWith(cookiePath)) return false
  return cookiePath.endsWith('/') || requestPath[cookiePath.length] === '/'
}

async function signIn() {
  const res = await galleryAuth(new NextRequest('https://tynnellhollinsphotography.com/api/gallery-auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slug: SLUG, password: PASSWORD }),
  }))
  expect(res.status).toBe(200)
  const cookie = res.cookies.get(`gauth_${SLUG}`)
  expect(cookie).toBeDefined()
  return cookie!
}

function downloadRequest() {
  return new NextRequest(`https://tynnellhollinsphotography.com/api/photos/${PHOTO_ID}/download?gallery=${SLUG}`)
}

const params = { params: Promise.resolve({ id: String(PHOTO_ID) }) }

beforeEach(() => {
  findMock.mockReset()
  findByIDMock.mockReset()
  safeLimitMock.mockReset().mockResolvedValue({ success: true })
  requestCookies = {}
  authMock.mockReset().mockResolvedValue({ user: null })
  downloads.clear()
  findMock.mockResolvedValue({ docs: [protectedGallery()] })
  findByIDMock.mockResolvedValue({ id: PHOTO_ID, filename: 'first-dance.jpg', url: 'https://media.example/first-dance.jpg' })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
    new Response('jpeg-bytes', { headers: { 'content-type': 'image/jpeg' } }),
  ))
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('protected gallery download auth', () => {
  it('serves the photo when the browser sends the cookie from sign-in', async () => {
    const cookie = await signIn()
    if (pathMatches(downloadRequest().nextUrl.pathname, cookie.path!)) {
      requestCookies[cookie.name] = cookie.value
    }

    const res = await download(downloadRequest(), params)

    expect(res.status).toBe(200)
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="first-dance.jpg"')
    expect(await res.text()).toBe('jpeg-bytes')
    // A private photo must not be kept where the next person could be handed it.
    expect(res.headers.get('cache-control')).toBe('private, no-store')
  })

  it('rejects a download with no gallery cookie', async () => {
    const res = await download(downloadRequest(), params)
    expect(res.status).toBe(401)
  })

  it('rejects a cookie minted for a different password', async () => {
    const cookie = await signIn()
    requestCookies[cookie.name] = cookie.value
    findMock.mockResolvedValue({ docs: [protectedGallery({ password: bcrypt.hashSync('rotated', 4) })] })

    const res = await download(downloadRequest(), params)
    expect(res.status).toBe(401)
  })

  it('refuses a photo that is not in the gallery even with a valid cookie', async () => {
    const cookie = await signIn()
    requestCookies[cookie.name] = cookie.value
    findMock.mockResolvedValue({ docs: [protectedGallery({ photos: [{ photo: 7 }] })] })

    const res = await download(downloadRequest(), params)
    expect(res.status).toBe(404)
  })
})

describe('downloads nobody should get', () => {
  const open = { isPasswordProtected: false }

  it.each([
    ['she has not switched downloads on', { allowDownload: false }, 403],
    ['the gallery is still a draft', { status: 'draft' }, 404],
    ['the gallery has expired', { expiresAt: '2020-01-01T00:00:00.000Z' }, 403],
  ])('refuses when %s', async (_why, change, status) => {
    findMock.mockResolvedValue({ docs: [protectedGallery({ ...open, ...change })] })

    const res = await download(downloadRequest(), params)

    expect(res.status).toBe(status)
    expect(findByIDMock).not.toHaveBeenCalled()
  })

  // Photo numbers are small and in order: without a gallery there is nothing to check against,
  // and the whole library could be walked through.
  it('refuses when no gallery is named', async () => {
    const res = await download(new NextRequest(`https://tynnellhollinsphotography.com/api/photos/${PHOTO_ID}/download`), params)

    expect(res.status).toBe(400)
    expect(findByIDMock).not.toHaveBeenCalled()
  })
})

// The public file is only a display-size copy. What a client is entitled to is the original.
describe('the full-resolution download', () => {
  beforeEach(() => {
    privateGet.mockReset()
    findMock.mockResolvedValue({ docs: [protectedGallery({ isPasswordProtected: false })] })
    findByIDMock.mockResolvedValue({ id: PHOTO_ID, filename: 'first-dance.jpg', url: 'https://media.example/first-dance.jpg', originalKey: 'abc/first-dance.jpg' })
  })

  it('serves the private original, not the public display copy', async () => {
    privateGet.mockResolvedValue({ body: new Response('full-res-bytes').body, contentType: 'image/jpeg' })

    const res = await download(downloadRequest(), params)

    expect(privateGet).toHaveBeenCalledWith('abc/first-dance.jpg')
    expect(await res.text()).toBe('full-res-bytes')
  })

  it('fails, rather than quietly serving the smaller copy, when the original cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    privateGet.mockRejectedValue(new Error('NoSuchKey'))

    const res = await download(downloadRequest(), params)

    expect(res.status).toBe(502)
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('protection switched on with no password set', () => {
  it('refuses the download instead of treating the gallery as open', async () => {
    findMock.mockResolvedValue({ docs: [protectedGallery({ password: null })] })

    const res = await download(downloadRequest(), params)

    expect(res.status).toBe(401)
  })
})

describe('download file name', () => {
  const named = (filename: string) => {
    findMock.mockResolvedValue({ docs: [protectedGallery({ isPasswordProtected: false })] })
    findByIDMock.mockResolvedValue({ id: PHOTO_ID, filename, url: 'https://media.example/photo.jpg' })
    return download(downloadRequest(), params)
  }

  // A header can only carry plain characters, so any other name used to fail the download.
  it('downloads a photo whose name has accents, other alphabets or emoji', async () => {
    const res = await named("Zoë's 結婚 📷.jpg")

    expect(res.status).toBe(200)
    expect(res.headers.get('content-disposition')).toBe(
      "attachment; filename=\"Zo_'s __ __.jpg\"; filename*=UTF-8''Zo%C3%AB%27s%20%E7%B5%90%E5%A9%9A%20%F0%9F%93%B7.jpg",
    )
  })

  it('keeps quotes and line breaks out of the header', async () => {
    const res = await named('a"b\r\nc.jpg')

    expect(res.status).toBe(200)
    expect(res.headers.get('content-disposition')).toBe("attachment; filename=\"ab__c.jpg\"; filename*=UTF-8''a%22b%0D%0Ac.jpg")
  })
})

describe('a gallery with a download limit', () => {
  const limited = (downloadLimit: number) => {
    findMock.mockResolvedValue({ docs: [protectedGallery({
      id: 5, isPasswordProtected: false, downloadLimit, photos: [{ photo: 42 }, { photo: 43 }, { photo: 44 }],
    })] })
    // A body can only be read once, so every fetch gets its own.
    vi.stubGlobal('fetch', vi.fn(async () => new Response('jpeg-bytes', { headers: { 'content-type': 'image/jpeg' } })))
  }
  const save = (id: number) => download(
    new NextRequest(`https://tynnellhollinsphotography.com/api/photos/${id}/download?gallery=${SLUG}`),
    { params: Promise.resolve({ id: String(id) }) },
  )

  it('refuses another photo once the downloads are used up', async () => {
    limited(2)

    expect((await save(42)).status).toBe(200)
    expect((await save(43)).status).toBe(200)
    const refused = await save(44)

    expect(refused.status).toBe(403)
    expect(await refused.text()).toBe('Download limit reached')
  })

  it('lets a photo already downloaded be saved again when none are left', async () => {
    limited(1)

    expect((await save(42)).status).toBe(200)
    expect((await save(42)).status).toBe(200)
  })

  it('gives the last download to only one of two devices asking at once', async () => {
    limited(1)

    const both = await Promise.all([save(42), save(43)])

    expect(both.map(res => res.status).sort()).toEqual([200, 403])
  })

  // A link checker or download manager asks about an address without saving anything.
  it('does not use one up when the address is only being checked', async () => {
    limited(1)
    await download(
      new NextRequest(`https://tynnellhollinsphotography.com/api/photos/42/download?gallery=${SLUG}`, { method: 'HEAD' }),
      { params: Promise.resolve({ id: '42' }) },
    )

    expect((await save(43)).status).toBe(200)
  })

  it('does not use one up when the photo cannot be fetched', async () => {
    limited(1)
    vi.mocked(fetch).mockResolvedValueOnce(new Response('', { status: 500 }))

    expect((await save(42)).status).toBe(502)
    expect((await save(43)).status).toBe(200)
  })

  it('does not count downloads made by someone signed in to the studio', async () => {
    limited(1)
    authMock.mockResolvedValue({ user: { id: 1 } })

    const own = await save(42)
    expect(own.status).toBe(200)
    // Tells the gallery page to leave its count alone.
    expect(own.headers.get('x-download-counted')).toBe('no')
    expect((await save(43)).status).toBe(200)
    authMock.mockResolvedValue({ user: null })
    expect((await save(44)).status).toBe(200)
  })
})
