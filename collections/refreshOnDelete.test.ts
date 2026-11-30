import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { CollectionConfig } from 'payload'

const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath }))

import { Galleries } from './Galleries'
import { Photos } from './Photos'
import { Posts } from './Posts'
import { Services } from './Services'
import { Testimonials } from './Testimonials'

// Saving refreshed the public pages but deleting did not, so a deleted post or review stayed
// on the site until the cached page expired.
const remove = async (collection: CollectionConfig, doc: object) => {
  for (const hook of collection.hooks?.afterDelete ?? []) {
    await hook({ doc, id: 1, req: {}, collection, context: {} } as unknown as Parameters<typeof hook>[0])
  }
}

const cases: [string, CollectionConfig, object, string[]][] = [
  ['a blog post', Posts, { slug: 'spring' }, ['/blog/spring', '/blog']],
  ['a testimonial', Testimonials, {}, ['/', '/testimonials']],
  ['a service', Services, {}, ['/services', '/book']],
  ['a photo', Photos, {}, ['/portfolio', '/']],
  ['a gallery', Galleries, { slug: 'smith' }, ['/portfolio/smith', '/portfolio']],
]

// Braces matter: a function returned from beforeEach is run as the test's cleanup.
beforeEach(() => {
  revalidatePath.mockReset()
})

describe('deleting something shown on the site', () => {
  it.each(cases)('refreshes the pages that showed %s', async (_name, collection, doc, paths) => {
    await remove(collection, doc)

    expect(revalidatePath.mock.calls.map(([path]) => path)).toEqual(expect.arrayContaining(paths))
  })

  // A script has no page cache to refresh, and the delete must still go through.
  it.each(cases)('still deletes %s outside the web server', async (_name, collection, doc) => {
    revalidatePath.mockImplementation(() => {
      throw new Error('static generation store missing')
    })

    await expect(remove(collection, doc)).resolves.toBeUndefined()
  })
})
