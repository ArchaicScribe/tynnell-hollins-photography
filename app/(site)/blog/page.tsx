import { cache } from 'react'
import type { Metadata } from 'next'
import Image from 'next/image'
import { getPayload } from 'payload'
import { Render } from '@measured/puck/rsc'
import config from '@payload-config'
import { config as puckConfig } from '@/app/builder/puck.config'
import { resolveBlockData } from '@/app/builder/resolveBlockData'
import { publicCover } from '@/app/lib/publicCover'
import JsonLd from '@/app/components/JsonLd/JsonLd'
import BlogClient from './BlogClient'
import { isPreviewMode, pageRenderData } from '@/app/lib/builderPreview'
import styles from './page.module.css'
import { PAGE_DESCRIPTIONS } from '@/app/constants/pageDescriptions'
import { publicPostsWhere } from '@/app/lib/publicPosts'

export const revalidate = 3600

// A builder page can be promoted to replace this real route - same pattern
// as About/Portfolio/Services/Testimonials/Contact (see collections/Pages.ts,
// app/(site)/about/page.tsx).
const getPromotedPage = cache(async () => {
  const payload = await getPayload({ config })
  const preview = await isPreviewMode()
  const { docs } = await payload.find({
    collection: 'pages',
    where: preview
      ? { promotedRoute: { equals: 'blog' } }
      : { and: [{ promotedRoute: { equals: 'blog' } }, { published: { equals: true } }] },
    limit: 1,
    depth: 0,
  })
  return docs[0] ?? null
})

export async function generateMetadata(): Promise<Metadata> {
  const promoted = await getPromotedPage()
  if (promoted) return { title: promoted.title, description: PAGE_DESCRIPTIONS.blog }
  return {
    title: 'Blog',
    description: PAGE_DESCRIPTIONS.blog,
  }
}

export default async function BlogPage() {
  const promoted = await getPromotedPage()

  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'posts',
    where: publicPostsWhere(),
    sort: '-publishedAt',
    depth: 1,
    limit: 200,
  })

  const posts = docs.map(p => ({
    id: p.id,
    title: p.title,
    slug: typeof p.slug === 'string' ? p.slug : '',
    publishedAt: p.publishedAt ?? null,
    category: p.category ?? null,
    excerpt: p.excerpt ?? null,
    coverImage: publicCover(p.coverImage),
  }))

  // Hero: most recent post's cover photo
  const hero = posts[0] ?? null
  const heroCoverUrl = hero?.coverImage?.sizes?.hero?.url ?? hero?.coverImage?.url ?? null

  // Unique categories present in posts, in definition order
  const CAT_ORDER = ['style-guide', 'portrait-sessions', 'weddings', 'behind-the-lens', 'client-education']
  const presentCats = CAT_ORDER.filter(c => posts.some(p => p.category === c))

  const blogSchema = posts.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    name: 'Journal',
    description: 'Photography tips, session guides, and stories from behind the lens by Tynnell Hollins.',
    url: 'https://www.tynnellhollinsphotography.com/blog',
    author: { '@type': 'Person', name: 'Tynnell Hollins', url: 'https://www.tynnellhollinsphotography.com/about' },
    blogPost: posts.slice(0, 10).map(p => ({
      '@type': 'BlogPosting',
      headline: p.title,
      description: p.excerpt ?? undefined,
      datePublished: p.publishedAt,
      url: `https://www.tynnellhollinsphotography.com/blog/${p.slug}`,
    })),
  } : null

  if (promoted) {
    const data = await pageRenderData(promoted)
    return (
      <>
        {blogSchema && <JsonLd data={blogSchema} />}
        <Render config={puckConfig} data={await resolveBlockData(data)} />
      </>
    )
  }

  return (
    <main className={styles.main}>
      {blogSchema && <JsonLd data={blogSchema} />}

      {/* Hero */}
      <section className={styles.hero} aria-label="Blog" data-nav-hero={heroCoverUrl ? '' : undefined}>
        {heroCoverUrl && (
          <Image
            src={heroCoverUrl}
            alt=""
            aria-hidden="true"
            fill
            priority
            sizes="100vw"
            quality={90}
            className={styles.heroPhoto}
          />
        )}
        <div className={styles.heroOverlay} aria-hidden="true" />
        <span className={styles.blogLabel} aria-hidden="true">B L O G</span>
      </section>

      {/* Filter + Grid + Load More (client) */}
      <BlogClient posts={posts} categories={presentCats} />
    </main>
  )
}
