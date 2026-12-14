import { describe, it, expect, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { matches } from '@/test/matchesWhere'

const PAST = '2020-01-01T00:00:00.000Z'
const gallery = (photoId: number, extra: Record<string, unknown> = {}) => ({
  status: 'published', isPasswordProtected: false, expiresAt: null, photos: [{ photo: photoId }], ...extra,
})
const photo = (id: number, category: string | null) => ({
  id, category, title: `Photo ${id}`, url: `https://media.example/${id}.jpg`, alt: null, caption: null,
})
const collections: Record<string, Record<string, unknown>[]> = {
  galleries: [
    gallery(1, { isPasswordProtected: true }),
    gallery(2, { status: 'draft' }),
    gallery(3, { expiresAt: PAST }),
    gallery(4),
  ],
  // Photo 6 has no category: a client upload, or something still being sorted.
  photos: [1, 2, 3, 4, 5]
    .map((id) => ({ ...photo(id, 'weddings'), ...(id === 5 ? { sizes: { hero: { url: 'https://media.example/5-wide.jpg' }, full: { url: 'https://media.example/5-full.jpg' } } } : {}) }))
    .concat(photo(6, null)),
}

vi.mock('payload', () => ({
  getPayload: async () => ({
    find: async ({ collection, where }: { collection: string; where?: Record<string, unknown> }) => ({
      docs: collections[collection].filter((doc) => matches(doc, where)),
    }),
  }),
}))
vi.mock('@payload-config', () => ({ default: {} }))
// Signed in; test/studioAccess.test.ts covers the refusal.
vi.mock('@/app/lib/builderAuth', () => ({ requireBuilderUser: async () => ({ payload: {} }) }))

const { GET } = await import('./route')

describe('GET /api/portfolio-photos', () => {
  it('never lists a private gallery photo, or one with no category', async () => {
    const res = await GET(new NextRequest('https://tynnellhollinsphotography.com/api/portfolio-photos?category=all'))
    const body = await res.json()

    expect(body.photos.map((p: { id: string }) => p.id)).toEqual(['4', '5'])
  })

  it('opens a photo full screen with its uncropped copy', async () => {
    const res = await GET(new NextRequest('https://tynnellhollinsphotography.com/api/portfolio-photos?category=all'))
    const body = await res.json()

    expect(body.photos[1].fullUrl).toBe('https://media.example/5-full.jpg')
  })
})
