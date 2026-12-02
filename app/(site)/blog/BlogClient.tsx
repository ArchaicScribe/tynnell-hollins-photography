'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import styles from './page.module.css'
import type { Cover } from '@/app/lib/publicCover'
import { usableAlt } from '@/app/lib/photoAlt'

type PostSummary = {
  id: number
  title: string
  slug: string
  publishedAt: string | null
  category: string | null
  excerpt: string | null
  coverImage: Cover | null
}

const CATEGORY_LABELS: Record<string, string> = {
  'style-guide': 'Style Guide',
  'portrait-sessions': 'Portrait Sessions',
  'weddings': 'Weddings',
  'behind-the-lens': 'Behind the Lens',
  'client-education': 'Client Education',
}

const PAGE_SIZE = 12

function formatDate(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric',
  })
}

function getPhotoUrl(p: Cover | null): string | null {
  return p?.sizes?.card?.url ?? p?.sizes?.thumbnail?.url ?? p?.url ?? null
}

export default function BlogClient({
  posts,
  categories,
}: {
  posts: PostSummary[]
  categories: string[]
}) {
  const [activeCategory, setActiveCategory] = useState<string | null>(null)
  const [visible, setVisible] = useState(PAGE_SIZE)

  const filtered = activeCategory
    ? posts.filter(p => p.category === activeCategory)
    : posts

  const shown = filtered.slice(0, visible)
  const hasMore = visible < filtered.length

  return (
    <>
      {/* Filter bar. Nothing to filter until there is a post. */}
      {posts.length > 0 && (
        <div className={styles.filterBar}>
          <nav className={styles.filterCats} aria-label="Filter by category">
            <button
              className={activeCategory === null ? styles.filterCatActive : styles.filterCat}
              onClick={() => { setActiveCategory(null); setVisible(PAGE_SIZE) }}
            >
              All
            </button>
            {categories.map(cat => (
              <button
                key={cat}
                className={activeCategory === cat ? styles.filterCatActive : styles.filterCat}
                onClick={() => { setActiveCategory(cat); setVisible(PAGE_SIZE) }}
              >
                {CATEGORY_LABELS[cat] ?? cat}
              </button>
            ))}
          </nav>
        </div>
      )}

      {/* Grid */}
      {shown.length === 0 ? (
        <p className={styles.emptyState}>{posts.length === 0 ? 'Stories are on their way.' : 'No posts in this category yet.'}</p>
      ) : (
        <section className={styles.grid} aria-label="Blog posts">
          {shown.map(post => {
            const coverUrl = getPhotoUrl(post.coverImage)
            return (
              <article key={post.id} className={styles.card}>
                <Link href={`/blog/${post.slug}`} className={styles.cardImageLink} tabIndex={-1} aria-hidden="true">
                  <div className={styles.cardImage}>
                    {coverUrl ? (
                      <Image
                        src={coverUrl}
                        alt={usableAlt(post.coverImage?.alt) ?? post.title}
                        fill
                        sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                        quality={90}
                        className={styles.cardPhoto}
                      />
                    ) : (
                      <div className={styles.cardPlaceholder} />
                    )}
                  </div>
                </Link>
                <div className={styles.cardBody}>
                  {post.category && (
                    <span className={styles.cardCat}>{CATEGORY_LABELS[post.category] ?? post.category}</span>
                  )}
                  <h2 className={styles.cardTitle}>
                    <Link href={`/blog/${post.slug}`} className={styles.cardLink}>
                      {post.title}
                    </Link>
                  </h2>
                  {post.publishedAt && (
                    <time className={styles.cardDate} dateTime={post.publishedAt}>
                      {formatDate(post.publishedAt)}
                    </time>
                  )}
                </div>
              </article>
            )
          })}
        </section>
      )}

      {/* Load More */}
      {hasMore && (
        <div className={styles.loadMoreWrap}>
          <button
            className={styles.loadMore}
            onClick={() => setVisible(v => v + PAGE_SIZE)}
          >
            Load More
          </button>
        </div>
      )}
    </>
  )
}
