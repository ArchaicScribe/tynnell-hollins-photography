// What an anonymous visitor can learn about a gallery that is not open to them.
import { describe, it, expect, vi, beforeEach } from 'vitest'

const find = vi.fn()
vi.mock('payload', () => ({ getPayload: async () => ({ find }) }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: () => undefined }) }))

const { default: GalleryPage, generateMetadata } = await import('./page')
const { GalleryPasswordGate } = await import('./GalleryPasswordGate')

const gallery = (extra: Record<string, unknown>) => ({
  slug: 'chemo',
  title: 'The Smith Family',
  category: 'family',
  status: 'published',
  coverPhoto: { url: 'https://media.example/private-cover.jpg' },
  photos: [],
  ...extra,
})

const props = { params: Promise.resolve({ slug: 'chemo' }), searchParams: Promise.resolve({}) }

beforeEach(() => { find.mockReset() })

describe('link preview details', () => {
  // The page itself answers "not found" for a draft, but Next still sends these details with it.
  it('says nothing about a draft gallery', async () => {
    find.mockResolvedValue({ docs: [gallery({ status: 'draft' })] })

    const meta = await generateMetadata(props)

    expect(JSON.stringify(meta)).not.toMatch(/Smith|family|private-cover/i)
    expect(meta.robots).toEqual({ index: false })
  })
})

describe('password protection with no password set', () => {
  it('keeps the gallery locked instead of opening it', async () => {
    find.mockResolvedValue({ docs: [gallery({ isPasswordProtected: true, password: null })] })

    const page = await GalleryPage(props)

    expect(page.type).toBe(GalleryPasswordGate)
  })
})
