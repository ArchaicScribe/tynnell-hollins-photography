// Server only: the pages the menu, footer and sitemap leave out because there is nothing on them.
import { cache } from 'react'
import { getPayload } from 'payload'
import config from '@payload-config'
import { publicPostsWhere } from '@/app/lib/publicPosts'

const LIST_PAGES = [
  { href: '/services', route: 'services', collection: 'services', listBlock: 'LiveServices' },
  { href: '/testimonials', route: 'testimonials', collection: 'testimonials', listBlock: 'LiveTestimonials' },
  { href: '/blog', route: 'blog', collection: 'posts', listBlock: 'LiveBlog' },
] as const

// A page is empty while it holds no more than a title and an empty list. Anything else she adds
// to it in the website editor counts as something to see. A failed read hides nothing.
export const getEmptyPages = cache(async (): Promise<string[]> => {
  try {
    const payload = await getPayload({ config })
    const empty = await Promise.all(
      LIST_PAGES.map(async ({ href, route, collection, listBlock }) => {
        const entries = await payload.find({
          collection,
          where: collection === 'posts' ? publicPostsWhere() : {},
          limit: 1,
          depth: 0,
        })
        if (entries.docs.length > 0) return null

        const { docs } = await payload.find({
          collection: 'pages',
          where: { and: [{ promotedRoute: { equals: route } }, { published: { equals: true } }] },
          limit: 1,
          depth: 0,
        })
        const blocks = (docs[0]?.content as { content?: { type: string }[] } | null | undefined)?.content ?? []
        return blocks.filter((block) => block.type !== listBlock).length > 1 ? null : href
      }),
    )
    // The same rule as the booking page: a package with nothing to pay is not offered there.
    const { docs: services } = await payload.find({ collection: 'services', limit: 50, depth: 0 })
    const bookable = services.some((service) => (service.depositAmount ?? 0) > 0)
    return [...empty.filter((href) => href !== null), ...(bookable ? [] : ['/book'])]
  } catch {
    return []
  }
})
