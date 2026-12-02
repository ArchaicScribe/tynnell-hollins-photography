import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

// These lists feed the page builder's editor. Public pages read the database directly, so
// nobody signed out needs them, and they answered even while the site showed Coming Soon.

const read = vi.fn(async () => ({ docs: [] }))
const readGlobal = vi.fn(async () => ({}))
vi.mock('payload', () => ({ getPayload: async () => ({ find: read, findGlobal: readGlobal }) }))
vi.mock('@payload-config', () => ({ default: {} }))

const signIn = vi.fn()
vi.mock('@/app/lib/builderAuth', () => ({ requireBuilderUser: () => signIn() }))

const routes = {
  'portfolio-albums?category=weddings': () => import('@/app/api/portfolio-albums/route'),
  'portfolio-photos?category=all': () => import('@/app/api/portfolio-photos/route'),
  'public-booking-dates': () => import('@/app/api/public-booking-dates/route'),
  'public-freebie-ready': () => import('@/app/api/public-freebie-ready/route'),
  'public-posts': () => import('@/app/api/public-posts/route'),
  'public-services': () => import('@/app/api/public-services/route'),
  'public-testimonials': () => import('@/app/api/public-testimonials/route'),
}

async function ask(path: keyof typeof routes) {
  const { GET } = (await routes[path]()) as { GET: (req: NextRequest) => Promise<Response> }
  return GET(new NextRequest(`https://www.tynnellhollinsphotography.com/api/${path}`))
}

beforeEach(() => {
  vi.clearAllMocks()
  signIn.mockResolvedValue({ payload: {} })
})

describe.each(Object.keys(routes) as (keyof typeof routes)[])('GET /api/%s', (path) => {
  it('refuses someone signed out without reading anything', async () => {
    signIn.mockResolvedValue(NextResponse.json({ error: 'Unauthorized' }, { status: 401 }))

    expect((await ask(path)).status).toBe(401)
    expect(read).not.toHaveBeenCalled()
    expect(readGlobal).not.toHaveBeenCalled()
  })

  it('answers the signed-in editor', async () => {
    expect((await ask(path)).status).toBe(200)
  })
})
