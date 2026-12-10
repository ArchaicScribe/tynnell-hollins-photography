import type { Metadata, ResolvingMetadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
import { Render } from '@measured/puck/rsc'
import type { Data } from '@measured/puck'
import { getPayload } from 'payload'
import config from '@payload-config'
import type { Photo } from '@/payload-types'
import JsonLd from '@/app/components/JsonLd/JsonLd'
import { blogBlocksConfig } from '@/app/blog-editor/blog-blocks.config'
import styles from './page.module.css'
import { usableAlt } from '@/app/lib/photoAlt'
import { getEmptyPages } from '@/app/lib/emptyPages'
import { publicPostsWhere } from '@/app/lib/publicPosts'
import { studioLongDate } from '@/app/lib/studioTime'

// Post content rarely changes once published - revalidate every 2 minutes for fresh edits
export const revalidate = 120

type Props = { params: Promise<{ slug: string }> }

export async function generateStaticParams() {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'posts',
    where: publicPostsWhere(),
    depth: 0,
    limit: 1000,
  })
  return docs.map(p => ({ slug: typeof p.slug === 'string' ? p.slug : '' }))
}

export async function generateMetadata({ params }: Props, parent: ResolvingMetadata): Promise<Metadata> {
  const { slug } = await params
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'posts',
    where: publicPostsWhere({ slug: { equals: slug } }),
    depth: 1,
    limit: 1,
  })
  const post = docs[0]
  // A draft answers "not found", but Next still sends these details with that answer.
  if (!post) return { title: 'Post', robots: { index: false } }

  const cover = typeof post.coverImage === 'object' && post.coverImage !== null
    ? post.coverImage as Photo
    : null
  const ogImageUrl = cover?.sizes?.hero?.url ?? cover?.url ?? null

  // A post's openGraph replaces the site's, so carry over what it would otherwise drop.
  const site = (await parent).openGraph
  const images = ogImageUrl ? [{ url: ogImageUrl, width: 1920, height: 1080, alt: post.title }] : site?.images

  return {
    title: `${post.title}`,
    description: post.excerpt ?? undefined,
    openGraph: {
      type: 'article',
      ...(post.publishedAt ? { publishedTime: post.publishedAt } : {}),
      siteName: site?.siteName,
      locale: site?.locale,
      ...(images ? { images } : {}),
    },
    ...(ogImageUrl ? { twitter: { images: [ogImageUrl] } } : {}),
  }
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params
  const payload = await getPayload({ config })

  const [{ docs }, { docs: relatedDocs }] = await Promise.all([
    payload.find({
      collection: 'posts',
      where: publicPostsWhere({ slug: { equals: slug } }),
      depth: 1,
      limit: 1,
    }),
    payload.find({
      collection: 'posts',
      where: publicPostsWhere({ slug: { not_equals: slug } }),
      sort: '-publishedAt',
      depth: 1,
      limit: 3,
    }),
  ])

  const post = docs[0]
  if (!post) notFound()

  // Booking is only offered when there is something to book.
  const bookable = !(await getEmptyPages()).includes('/book')

  const cover = typeof post.coverImage === 'object' && post.coverImage !== null
    ? post.coverImage as Photo
    : null
  const coverUrl = cover?.sizes?.hero?.url ?? cover?.url ?? null

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.tynnellhollinsphotography.com' },
      { '@type': 'ListItem', position: 2, name: 'Journal', item: 'https://www.tynnellhollinsphotography.com/blog' },
      { '@type': 'ListItem', position: 3, name: post.title, item: `https://www.tynnellhollinsphotography.com/blog/${post.slug}` },
    ],
  }

  const blogPostingSchema = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.excerpt ?? undefined,
    inLanguage: 'en-US',
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    author: {
      '@type': 'Person',
      name: 'Tynnell Hollins',
      url: 'https://www.tynnellhollinsphotography.com/about',
    },
    publisher: {
      '@type': 'Organization',
      name: 'Tynnell Hollins Photography',
      url: 'https://www.tynnellhollinsphotography.com',
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `https://www.tynnellhollinsphotography.com/blog/${post.slug}`,
    },
    url: `https://www.tynnellhollinsphotography.com/blog/${post.slug}`,
    ...(coverUrl && { image: coverUrl }),
  }

  return (
    <main className={styles.main}>
      <JsonLd data={breadcrumbSchema} />
      <JsonLd data={blogPostingSchema} />

      {/* Hero */}
      <header className={styles.header} data-nav-hero={coverUrl ? '' : undefined}>
        {coverUrl && (
          <div className={styles.coverImage}>
            <Image
              src={coverUrl}
              alt={usableAlt(cover?.alt) ?? post.title}
              fill
              priority
              sizes="100vw"
              quality={90}
              className={styles.coverPhoto}
            />
            <div className={styles.coverOverlay} />
          </div>
        )}
        <div className={styles.headerContent}>
          <p className={styles.eyebrow}>Journal</p>
          <h1 id="post-heading" className={styles.title}>{post.title}</h1>
          {post.publishedAt && (
            <time className={styles.date} dateTime={post.publishedAt}>
              {studioLongDate(post.publishedAt)}
            </time>
          )}
        </div>
      </header>

      {/* Body */}
      <article className={styles.article} aria-labelledby="post-heading">
        {post.excerpt && <p className={styles.excerpt}>{post.excerpt}</p>}
        {post.body && (
          <Render config={blogBlocksConfig} data={(post.body as Data) ?? { content: [], root: {} }} />
        )}
      </article>

      {/* Back link */}
      <div className={styles.footer}>
        <Link href="/blog" className={styles.back}>Back to Journal</Link>
      </div>

      {/* Booking CTA */}
      <section className={styles.cta}>
        <p className={styles.ctaEyebrow}>Inspired to book?</p>
        <h2 className={styles.ctaHeading}>{"Let's create"}<br />{"something together."}</h2>
        <div className={styles.ctaActions}>
          {bookable ? (
            <Link href="/book" className={styles.ctaBtn}>Book a Session</Link>
          ) : (
            <Link href="/contact" className={styles.ctaBtn}>Get in touch</Link>
          )}
          <Link href="/portfolio" className={styles.ctaBtnSecondary}>View Portfolio</Link>
        </div>
      </section>

      {/* Related posts */}
      {relatedDocs.length > 0 && (
        <section className={styles.related} aria-label="More from the Journal">
          <div className={styles.relatedInner}>
            <p className={styles.relatedLabel}>More from the Journal</p>
            <div className={styles.relatedGrid}>
              {relatedDocs.map((rp) => {
                const rpCover =
                  typeof rp.coverImage === 'object' && rp.coverImage !== null
                    ? (rp.coverImage as Photo)
                    : null
                const rpCoverUrl = rpCover?.sizes?.card?.url ?? rpCover?.url ?? null
                const rpSlug = typeof rp.slug === 'string' ? rp.slug : ''

                return (
                  <article key={rp.id} className={styles.relatedCard}>
                    {rpCoverUrl && (
                      <Link
                        href={`/blog/${rpSlug}`}
                        className={styles.relatedImageLink}
                        tabIndex={-1}
                        aria-hidden="true"
                      >
                        <div className={styles.relatedImage}>
                          <Image
                            src={rpCoverUrl}
                            alt={usableAlt(rpCover?.alt) ?? rp.title}
                            fill
                            sizes="(max-width: 768px) 100vw, 33vw"
                            quality={90}
                            className={styles.relatedPhoto}
                          />
                        </div>
                      </Link>
                    )}
                    <div className={styles.relatedBody}>
                      {rp.publishedAt && (
                        <time className={styles.relatedDate} dateTime={rp.publishedAt}>
                          {studioLongDate(rp.publishedAt)}
                        </time>
                      )}
                      <h3 className={styles.relatedTitle}>
                        <Link href={`/blog/${rpSlug}`} className={styles.relatedLink}>
                          {rp.title}
                        </Link>
                      </h3>
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        </section>
      )}

    </main>
  )
}
