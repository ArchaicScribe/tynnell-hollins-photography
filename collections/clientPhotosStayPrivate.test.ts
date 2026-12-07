import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { PayloadRequest } from 'payload'
import { Galleries } from './Galleries'

// Public photo lists hide a client's photos only while they sit in the client's gallery. A photo
// that leaves one still carries its category, so without this it turns up in the portfolio.

type Photo = { category: string | null; featured?: boolean }
type Gallery = { id: number; isPasswordProtected?: boolean; expiresAt?: string | null; photos: { photo: number }[] }

let photos: Record<number, Photo>
let galleries: Gallery[]

const req = {
  payload: {
    findByID: async ({ id }: { id: number }) => galleries.find((g) => g.id === id),
    find: async () => ({ docs: galleries }),
    delete: async () => ({ docs: [] }),
    update: async ({ where, data }: { where: { and: [{ id: { in: number[] } }, unknown] }; data: Partial<Photo> }) => {
      for (const id of where.and[0].id.in) if (!photos[id].featured) Object.assign(photos[id], data)
      return { docs: [], errors: [] }
    },
  },
} as unknown as PayloadRequest

const gallery = (id: number, ids: number[], rest: Partial<Gallery> = {}): Gallery => ({ id, photos: ids.map((photo) => ({ photo })), ...rest })

async function deleteGallery(id: number) {
  for (const hook of Galleries.hooks?.beforeDelete ?? []) await hook({ id, req } as never)
  galleries = galleries.filter((g) => g.id !== id)
}

async function saveGallery(after: Gallery) {
  const previousDoc = galleries.find((g) => g.id === after.id)
  galleries = galleries.map((g) => (g.id === after.id ? after : g))
  for (const hook of Galleries.hooks?.afterChange ?? []) await hook({ doc: after, previousDoc, operation: 'update', req } as never)
}

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

beforeEach(() => {
  photos = { 1: { category: 'family' }, 2: { category: 'family' }, 3: { category: 'family', featured: true } }
  galleries = [gallery(5, [1, 2, 3], { isPasswordProtected: true }), gallery(6, [2])]
})

describe('a client\'s photos stay off the public site', () => {
  it('when the client gallery is deleted', async () => {
    await deleteGallery(5)

    expect(photos[1].category).toBeNull()
  })

  it('when a photo is taken out of the client gallery', async () => {
    await saveGallery(gallery(5, [2, 3], { isPasswordProtected: true }))

    expect(photos[1].category).toBeNull()
  })

  it('when an expired gallery is deleted', async () => {
    galleries = [gallery(5, [1], { expiresAt: '2020-01-01' })]

    await deleteGallery(5)

    expect(photos[1].category).toBeNull()
  })

  it('without touching photos she shows elsewhere or put on the homepage herself', async () => {
    await deleteGallery(5)

    expect(photos[2].category).toBe('family')
    expect(photos[3].category).toBe('family')
  })

  it('and deleting an ordinary gallery leaves her portfolio as it was', async () => {
    galleries = [gallery(7, [1])]

    await deleteGallery(7)

    expect(photos[1].category).toBe('family')
  })
})