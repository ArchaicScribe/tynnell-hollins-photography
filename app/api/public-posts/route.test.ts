import { describe, it, expect, vi } from 'vitest'

const cover = {
  id: 7,
  alt: 'A field at dusk',
  url: 'https://media.example/field.jpg',
  filename: 'field.jpg',
  originalFilename: 'smith-family-private-name.jpg',
  originalKey: 'abc/field.jpg',
  filesize: 12345,
  sizes: {
    thumbnail: { url: 'https://media.example/field-400.jpg', filename: 'field-400.jpg', filesize: 1 },
    card: { url: 'https://media.example/field-1200.jpg', width: 1200 },
    hero: { url: 'https://media.example/field-2560.jpg' },
  },
}
vi.mock('@payload-config', () => ({ default: {} }))
// Signed in; test/studioAccess.test.ts covers the refusal.
vi.mock('@/app/lib/builderAuth', () => ({ requireBuilderUser: async () => ({ payload: {} }) }))
vi.mock('payload', () => ({
  getPayload: async () => ({
    find: async () => ({
      docs: [
        { id: 1, title: 'Spring', slug: 'spring', category: 'weddings', coverImage: cover },
        { id: 2, title: 'No cover', slug: 'none', coverImage: 9 },
      ],
    }),
  }),
}))

const { GET } = await import('./route')

describe('GET /api/public-posts', () => {
  // Anyone can call this, so it sends what shows a cover and nothing else from the record.
  it('sends only the picture and its description for a cover', async () => {
    const { posts } = await (await GET()).json()

    expect(posts[0].coverImage).toEqual({
      alt: 'A field at dusk',
      url: 'https://media.example/field.jpg',
      sizes: {
        thumbnail: { url: 'https://media.example/field-400.jpg' },
        card: { url: 'https://media.example/field-1200.jpg' },
        hero: { url: 'https://media.example/field-2560.jpg' },
      },
    })
  })

  it('sends no cover when the photo was not loaded', async () => {
    const { posts } = await (await GET()).json()

    expect(posts[1].coverImage).toBeNull()
  })
})
