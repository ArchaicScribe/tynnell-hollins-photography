// The built-in pages pick a picture by category when nothing is featured. That pick must not
// reach into a client's private gallery.
import { describe, it, expect, vi } from 'vitest'
import type { ReactNode } from 'react'
import { matches } from '@/test/matchesWhere'

const photo = (id: number, name: string) => ({ id, category: 'weddings', title: name, url: `https://media.example/${name}.jpg` })
const collections: Record<string, Record<string, unknown>[]> = {
  galleries: [{ status: 'published', isPasswordProtected: true, photos: [{ photo: 1 }] }],
  // The private one sorts first, so it is what an unfiltered query would return.
  photos: [photo(1, 'client-private'), photo(2, 'open-to-all')],
}

vi.mock('payload', () => ({
  getPayload: async () => ({
    find: async ({ collection, where }: { collection: string; where?: Record<string, unknown> }) => ({
      docs: (collections[collection] ?? []).filter((doc) => matches(doc, where)),
    }),
    findGlobal: async () => ({}),
  }),
}))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => ({
  draftMode: async () => ({ isEnabled: false }),
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}))

const { default: Home } = await import('./page')
const { default: About } = await import('./about/page')
const { default: Portfolio } = await import('./portfolio/page')

// Everything the page would send, as text.
const sent = (page: ReactNode) => JSON.stringify(page, (key, value) => (key === 'default' ? undefined : value))

describe('pictures chosen for her', () => {
  it.each([
    ['home page', Home],
    ['about page', About],
    ['portfolio page', Portfolio],
  ])('the %s never shows a photo from a private gallery', async (_name, page) => {
    const html = sent(await page())

    expect(html).toContain('open-to-all')
    expect(html).not.toContain('client-private')
  })
})
