// What the album page sends to a client's browser when downloads are on.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { fakeDownloadsTable } from '@/test/fakeDownloadsTable'

const find = vi.fn()
const downloads = fakeDownloadsTable()
vi.mock('payload', () => ({ getPayload: async () => ({ find, db: { pool: downloads.pool } }) }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))

const { default: GalleryPage } = await import('./page')

const photo = (id: number) => ({
  id,
  url: `https://media.example/original-${id}.jpg`,
  sizes: { card: { url: `https://media.example/card-${id}.jpg` }, hero: { url: `https://media.example/hero-${id}.jpg` } },
})

const open = async (downloadLimit: number | null) => {
  find.mockResolvedValue({ docs: [{
    id: 5, slug: 'smith', title: 'The Smith Family', category: 'family', status: 'published', allowDownload: true,
    downloadLimit, photos: [{ photo: photo(1) }, { photo: photo(2) }],
  }] })
  const page: ReactNode = await GalleryPage({ params: Promise.resolve({ slug: 'smith' }), searchParams: Promise.resolve({}) })
  return JSON.stringify(page, (key, value) => (key === 'default' ? undefined : value))
}
// Only the Download All button is given the gallery's title.
const offersAll = (sent: string) => sent.includes('"galleryTitle"')

const used = async (...ids: number[]) => {
  for (const id of ids) await downloads.pool.query('INSERT INTO gallery_downloads (gallery_id, photo_id) VALUES ($1, $2)', [5, id])
}

beforeEach(() => {
  find.mockReset()
  downloads.clear()
})

describe('an album with downloads on', () => {
  it('never sends the address of a full-size original', async () => {
    expect(await open(null)).not.toContain('original-')
    expect(await open(5)).not.toContain('original-')
  })

  // A small export has no large display copy; the full original must not stand in for it.
  it('never sends a full-size original for a photo without a large copy', async () => {
    const small = { id: 1, url: 'https://media.example/original-1.jpg', sizes: { card: { url: 'https://media.example/card-1.jpg' }, hero: { url: null } } }
    find.mockResolvedValue({ docs: [{ id: 5, slug: 'smith', title: 'Smith', category: 'family', status: 'published', allowDownload: false, coverPhoto: small, photos: [{ photo: small }] }] })
    const page: ReactNode = await GalleryPage({ params: Promise.resolve({ slug: 'smith' }), searchParams: Promise.resolve({}) })

    expect(JSON.stringify(page, (key, value) => (key === 'default' ? undefined : value))).not.toContain('original-')
  })

  // The other copies are cut to a fixed shape, which loses the top and bottom of an upright photo.
  it('opens a photo full screen with its uncropped copy', async () => {
    const upright = { ...photo(1), sizes: { ...photo(1).sizes, full: { url: 'https://media.example/full-1.jpg' } } }
    find.mockResolvedValue({ docs: [{ id: 5, slug: 'smith', title: 'Smith', category: 'family', status: 'published', photos: [{ photo: upright }] }] })
    const page: ReactNode = await GalleryPage({ params: Promise.resolve({ slug: 'smith' }), searchParams: Promise.resolve({}) })

    expect(JSON.stringify(page, (key, value) => (key === 'default' ? undefined : value))).toContain('"fullUrl":"https://media.example/full-1.jpg"')
  })

  it('gives every photo its own download, with or without a limit', async () => {
    expect(await open(null)).toContain('"downloads":{')
    expect(await open(5)).toContain('"downloads":{')
  })

  it('offers Download All only when everything still to download fits', async () => {
    expect(offersAll(await open(null))).toBe(true)
    expect(offersAll(await open(1))).toBe(false)

    await used(1)
    expect(offersAll(await open(2))).toBe(true)

    // Two downloads went on photos since taken out of the gallery: one is left, two are wanted.
    downloads.clear()
    await used(98, 99)
    expect(offersAll(await open(3))).toBe(false)
  })
})
