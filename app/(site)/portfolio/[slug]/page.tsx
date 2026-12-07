import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'
import config from '@payload-config'
import type { Photo } from '@/payload-types'
import { isGalleryExpired } from '@/app/lib/galleryExpiry'
import { categoryPage } from '@/app/lib/categoryPage'
import { findGallery, isGallerySlug, renderAlbum } from './renderAlbum'

// Investigated for ISR (TYN-291) and kept force-dynamic: whether this page
// reads the gauth_ cookie depends on gallery.isPasswordProtected, a DB value
// only known at request time. Converting to ISR would risk caching a private
// gallery's full photo set for anonymous visitors (or serving the password
// gate to an already-authorized one) depending on who happened to trigger
// the cached render - the App Router has no per-request cache-mode switch
// for a single route, so this stays fully dynamic.
export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ from?: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'galleries',
    where: { slug: { equals: slug } },
    depth: 1,
    limit: 1,
  })
  const gallery = docs[0]
  // A draft answers "not found", but Next still sends these details with that answer.
  if (!gallery || gallery.status === 'draft') return { title: 'Gallery', robots: { index: false } }

  // Don't reveal the gallery name or cover image in metadata before auth,
  // or for an expired gallery whose content is no longer accessible. Expiry
  // is checked first, matching the same precedence used in the page body
  // below - an expired gallery is "Gallery Expired" regardless of whether
  // it also happens to be password protected.
  if (isGalleryExpired(gallery.expiresAt)) {
    return { title: 'Gallery Expired', robots: { index: false } }
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if ((gallery as any).isPasswordProtected) {
    return { title: 'Private Gallery', robots: { index: false } }
  }

  const cover = typeof gallery.coverPhoto === 'object' && gallery.coverPhoto !== null
    ? gallery.coverPhoto as Photo
    : null
  const ogImageUrl = cover?.sizes?.hero?.url ?? cover?.url ?? null

  return {
    title: `${gallery.title}`,
    description: `${gallery.title}, a ${gallery.category} session by Tynnell Hollins Photography.`,
    ...(ogImageUrl && {
      openGraph: {
        images: [{ url: ogImageUrl, width: 1920, height: 1080, alt: gallery.title }],
      },
      twitter: {
        images: [ogImageUrl],
      },
    }),
    // Search Engine Visibility (TYN-325): unlike the password/expired cases
    // above, this is a plain indexing preference, not a security gate - the
    // real title/description/OG image are still returned so shared links
    // preview correctly, only `robots.index` is suppressed.
    ...(gallery.seoIndexable === false && { robots: { index: false } }),
  }
}

export default async function GalleryPage({ params, searchParams }: Props) {
  const { slug } = await params
  if (!slug || !isGallerySlug(slug)) notFound()
  // Anyone can type this, and a repeated one arrives as a list: only a known category is used.
  const asked = (await searchParams).from
  const category = categoryPage(asked)
  const back = category ? { href: category.href, text: `Back to ${category.label}` } : { href: '/portfolio', text: 'Back to Portfolio' }
  const gallery = await findGallery(slug)

  if (!gallery || gallery.status === 'draft') notFound()

  return renderAlbum(slug, gallery, { back })
}
