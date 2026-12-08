import { describe, it, expect, vi } from 'vitest'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

import { blockDeletingUsedPhoto } from './photoDeleteGuard'
import { Photos } from './Photos'

// Deleting a photo removes its files, so anything on the site still showing it breaks. Some
// places also fail in the database with no reason given (a gallery row or a homepage slide
// cannot be left empty). The delete is refused and says where the photo is.
const HOST = 'https://media.example.test'
const photo = { id: 7, filename: 'beach.jpg', sizes: { thumbnail: { filename: 'beach-400x300.jpg' }, card: { filename: 'beach-1200x900.jpg' } } }

type Site = { collections?: Record<string, unknown[]>; globals?: Record<string, unknown> }

const remove = ({ collections = {}, globals = {} }: Site) => {
  const payload = {
    findByID: async () => photo,
    find: async ({ collection }: { collection: string }) => ({ docs: collections[collection] ?? [] }),
    findGlobal: async ({ slug }: { slug: string }) => globals[slug] ?? {},
  }
  return blockDeletingUsedPhoto({ id: 7, req: { payload } } as unknown as Parameters<typeof blockDeletingUsedPhoto>[0])
}

const reason = async (site: Site) => remove(site).then(() => null, (err: Error) => err.message)

describe('deleting a photo', () => {
  it('is refused while a gallery holds it, with a reason she can read', async () => {
    await expect(remove({ collections: { galleries: [{ title: 'Smith wedding', photos: [{ photo: 7 }] }] } })).rejects.toMatchObject({
      status: 409,
      isPublic: true,
      message: 'This photo is used in the gallery "Smith wedding". Take it out of there first, then delete it.',
    })
  })

  it('is refused for every other place that shows it, naming each one', async () => {
    const message = await reason({
      collections: {
        galleries: [{ title: 'Favorites', photos: [], coverPhoto: 7 }, { title: 'Jones family', photos: [], heroPhoto: 7 }],
        posts: [{ title: 'Spring minis', coverImage: 7 }, { title: 'What to wear', draftEdits: { coverImage: 7 } }],
        testimonials: [{ clientName: 'Ana R.', photo: 7 }],
        pages: [
          { title: 'Portraits', content: { content: [{ type: 'Hero', props: { image: `${HOST}/beach-1200x900.jpg` } }] } },
          { title: 'Weddings', draftContent: { content: [{ type: 'Text', props: { html: `<img src="${HOST}/beach.jpg?v=2">` } }] } },
        ],
      },
      globals: {
        'hero-slides': { slides: [{ image: 7 }] },
        'about-page': { values: [{ photo: 7 }] },
        'site-config': { menuCards: [{ imageUrl: `${HOST}/beach-400x300.jpg` }] },
        'site-design': { logoUrl: `${HOST}/beach.jpg` },
      },
    })

    for (const place of [
      'the cover of the gallery "Favorites"',
      'the banner of the gallery "Jones family"',
      'the blog post "Spring minis"',
      'the blog post "What to wear"',
      'the testimonial from Ana R.',
      'the pages "Portraits" and "Weddings"',
      'the homepage slideshow',
      'the About page',
      'the menu cards in Site Settings',
      'the logo, tab icon or watermark in Design',
    ]) expect(message).toContain(place)
  })

  it('goes ahead when nothing uses it, even if another photo with a similar name is on a page', async () => {
    await expect(remove({
      collections: {
        galleries: [{ title: 'Smith wedding', photos: [{ photo: 8 }], coverPhoto: 8 }],
        pages: [{ title: 'Portraits', content: { content: [{ props: { image: `${HOST}/beach-1.jpg`, other: `${HOST}/the-beach.jpg` } }] } }],
      },
    })).resolves.toBeUndefined()
  })

  it('goes ahead when a page only has a saved copy of a section that loads its photos itself', async () => {
    await expect(remove({
      collections: {
        pages: [{ title: 'My work', content: { content: [{ type: 'PortfolioGrid', props: { category: 'portraits', resolvedPhotos: [{ id: 7, url: `${HOST}/beach-1200x900.jpg` }] } }] } }],
      },
    })).resolves.toBeUndefined()
  })

  it('is checked by the Photos collection', () => {
    expect(Photos.hooks?.beforeDelete).toContain(blockDeletingUsedPhoto)
  })
})
