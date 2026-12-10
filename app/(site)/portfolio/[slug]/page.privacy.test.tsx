// Who gets to see a client's gallery, and what anyone else can learn about it.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { isValidElement, type ReactNode } from 'react'

process.env.PAYLOAD_SECRET = 'test-secret'

const find = vi.fn()
const cookie = vi.hoisted(() => ({ jar: {} as Record<string, string> }))
vi.mock('payload', () => ({ getPayload: async () => ({ find }) }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (name: string) => (cookie.jar[name] ? { value: cookie.jar[name] } : undefined) }) }))
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  notFound: () => {
    throw new Error('not found')
  },
}))

const { default: GalleryPage, generateMetadata } = await import('./page')
const { GalleryPasswordGate } = await import('./GalleryPasswordGate')
const { GalleryExpiredNotice } = await import('./GalleryExpiredNotice')
const { makeGalleryToken } = await import('@/app/lib/galleryAccess')

const gallery = (extra: Record<string, unknown>) => ({
  slug: 'chemo',
  title: 'The Smith Family',
  category: 'family',
  status: 'published',
  coverPhoto: { url: 'https://media.example/private-cover.jpg' },
  photos: [{ photo: { id: 1, url: 'https://media.example/private-photo.jpg' } }],
  ...extra,
})
const locked = { isPasswordProtected: true, password: 'stored-hash' }
const SECRETS = /Smith|private-cover|private-photo/i

const props = { params: Promise.resolve({ slug: 'chemo' }), searchParams: Promise.resolve({}) }

// Everything the page would send, as text.
const sent = (page: ReactNode) => JSON.stringify(page, (key, value) => (key === 'default' ? undefined : value))
const open = async (extra: Record<string, unknown>) => {
  find.mockResolvedValue({ docs: [gallery(extra)] })
  return GalleryPage(props)
}
const kind = (page: ReactNode) => (isValidElement(page) ? page.type : null)

beforeEach(() => {
  find.mockReset()
  cookie.jar = {}
})

describe('a password protected gallery', () => {
  it('shows only the password box to someone who has not entered the password', async () => {
    const page = await open(locked)

    expect(kind(page)).toBe(GalleryPasswordGate)
    expect(sent(page)).not.toMatch(SECRETS)
  })

  it('opens for someone who has', async () => {
    cookie.jar.gauth_chemo = makeGalleryToken('chemo', 'stored-hash')

    expect(sent(await open(locked))).toContain('private-photo')
  })

  it('stays locked for a made-up pass, or one from before the password changed', async () => {
    for (const pass of ['yes', makeGalleryToken('chemo', 'old-hash'), makeGalleryToken('other-gallery', 'stored-hash')]) {
      cookie.jar.gauth_chemo = pass
      expect.soft(kind(await open(locked)), pass).toBe(GalleryPasswordGate)
    }
  })

  it('stays locked when no password has been set yet', async () => {
    expect(kind(await open({ isPasswordProtected: true, password: null }))).toBe(GalleryPasswordGate)
  })
})

describe('a gallery that is closed', () => {
  it('is not found while it is a draft', async () => {
    await expect(open({ status: 'draft' })).rejects.toThrow('not found')
  })

  it('shows only that it has expired, even to someone who had the password', async () => {
    cookie.jar.gauth_chemo = makeGalleryToken('chemo', 'stored-hash')

    const page = await open({ ...locked, expiresAt: '2020-01-01T00:00:00.000Z' })

    expect(kind(page)).toBe(GalleryExpiredNotice)
    expect(sent(page)).not.toMatch(SECRETS)
  })
})

// Next sends these details with every answer, "not found" and password box included.
describe('link preview details', () => {
  it('say nothing about a draft, private or expired gallery', async () => {
    for (const extra of [{ status: 'draft' }, locked, { expiresAt: '2020-01-01T00:00:00.000Z' }]) {
      find.mockResolvedValue({ docs: [gallery(extra)] })
      const meta = await generateMetadata(props)

      expect.soft(JSON.stringify(meta), JSON.stringify(extra)).not.toMatch(SECRETS)
      expect.soft(meta.robots, JSON.stringify(extra)).toEqual({ index: false })
    }
  })
})

describe('the back link', () => {
  function backLink(node: unknown): string | null {
    if (Array.isArray(node)) return node.reduce<string | null>((hit, child) => hit ?? backLink(child), null)
    const found = (node as { props?: { href?: unknown; children?: unknown } } | null)?.props
    if (!found) return null
    return typeof found.href === 'string' && found.href.startsWith('/') ? found.href : backLink(found.children)
  }

  it('ignores anything made up in the address', async () => {
    find.mockResolvedValue({ docs: [gallery({})] })
    for (const from of [['a', 'b'], 'call-this-number']) {
      const page = await GalleryPage({ ...props, searchParams: Promise.resolve({ from: from as string }) })
      expect.soft(backLink(page), String(from)).toBe('/portfolio')
    }
  })
})

describe('booking from an album anyone can open', () => {
  const openWith = async (services: unknown[]) => {
    find.mockImplementation(async ({ collection }: { collection: string }) => ({ docs: collection === 'galleries' ? [gallery({})] : collection === 'services' ? services : [] }))
    return sent(await GalleryPage(props))
  }

  it('is offered once a package can be booked, and not before', async () => {
    expect(await openWith([{ id: 1, depositAmount: 200 }])).toContain('"/book"')

    const before = await openWith([])
    expect(before).not.toContain('"/book"')
    expect(before).toContain('"/contact"')
  })
})
