import type { MetadataRoute } from 'next'
import { getPayload } from 'payload'
import config from '@payload-config'
import { isGalleryPubliclyVisible } from '@/app/lib/galleryVisibility'
import { CANONICAL_URL } from '@/app/lib/constants'
import { publicPostsWhere } from '@/app/lib/publicPosts'
import { getEmptyPages } from '@/app/lib/emptyPages'

export const revalidate = 3600

const BASE_URL = CANONICAL_URL

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const payload = await getPayload({ config })

  // Static pages
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: BASE_URL,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: `${BASE_URL}/portfolio`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/about`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/services`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/blog`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/contact`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/testimonials`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${BASE_URL}/book`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.7,
    },
  ]

  // Dynamic gallery pages: only galleries anyone can open (not draft, not
  // password protected, not expired) and that haven't opted out of search
  // indexing (seoIndexable, TYN-325).
  const { docs: galleries } = await payload.find({
    collection: 'galleries',
    where: { status: { not_equals: 'draft' } },
    depth: 0,
    limit: 1000,
  })

  const galleryPages: MetadataRoute.Sitemap = galleries
    .filter(g => isGalleryPubliclyVisible(g) && g.seoIndexable !== false)
    .filter((g): g is typeof g & { slug: string } => typeof g.slug === 'string' && g.slug.length > 0)
    .map(g => ({
      url: `${BASE_URL}/portfolio/${g.slug}`,
      lastModified: new Date(g.updatedAt),
      changeFrequency: 'monthly' as const,
      priority: 0.8,
    }))

  // Public blog posts only
  const { docs: posts } = await payload.find({
    collection: 'posts',
    where: publicPostsWhere(),
    depth: 0,
    limit: 1000,
  })

  const postPages: MetadataRoute.Sitemap = posts
    .filter((p): p is typeof p & { slug: string } => typeof p.slug === 'string' && p.slug.length > 0)
    .map(p => ({
      url: `${BASE_URL}/blog/${p.slug}`,
      lastModified: new Date(p.updatedAt),
      changeFrequency: 'monthly' as const,
      priority: 0.6,
    }))

  // Published builder pages (visual page builder)
  const { docs: builderPages } = await payload.find({
    collection: 'pages',
    where: { published: { equals: true } },
    depth: 0,
    limit: 1000,
  })

  const builderPageEntries: MetadataRoute.Sitemap = builderPages
    .filter((p): p is typeof p & { slug: string } => typeof p.slug === 'string' && p.slug.length > 0)
    .map(p => ({
      // The home page and promoted pages are listed at the address they render at.
      url: p.isHomepage ? BASE_URL : `${BASE_URL}/${p.promotedRoute || p.slug}`,
      lastModified: new Date(p.updatedAt),
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    }))

  // One entry per address; the first (the fixed list) wins.
  const seen = new Map<string, MetadataRoute.Sitemap[number]>()
  for (const entry of [...staticPages, ...galleryPages, ...postPages, ...builderPageEntries]) {
    if (!seen.has(entry.url)) seen.set(entry.url, entry)
  }
  for (const href of await getEmptyPages()) seen.delete(`${BASE_URL}${href}`)
  return [...seen.values()]
}
