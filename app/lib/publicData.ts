// Server only: what the page builder's live blocks show, read from the database.
//
// Public pages call these directly (app/builder/resolveBlockData.ts). The editor runs in the
// browser, where the database is out of reach, so it gets the same answers from the
// /api/public-* and /api/portfolio-* routes, which call these too and need a sign-in. Each
// returns only the fields a public page shows, never the whole record.
//
// A failed read throws, except where noted, so a public page keeps its last good copy.
import { getPayload } from 'payload'
import config from '@payload-config'
import type { Photo } from '@/payload-types'
import { publicCover } from '@/app/lib/publicCover'
import { excludePhotoIds, getPrivateOnlyPhotoIds, isGalleryPubliclyVisible } from '@/app/lib/galleryVisibility'
import { isSafeLink } from '@/app/lib/safeLink'
import { computeBookingDateBounds } from '@/app/lib/validation'
import { getContactNotice } from '@/app/lib/availability'
import { usableAlt } from '@/app/lib/photoAlt'
import { publicPostsWhere } from '@/app/lib/publicPosts'

const db = () => getPayload({ config })

const CATEGORIES = ['weddings', 'portraits', 'families', 'couples', 'brands'] as const
type Category = (typeof CATEGORIES)[number]
const isCategory = (value: unknown): value is Category => (CATEGORIES as readonly unknown[]).includes(value)

// The same query the hardcoded /services page runs: all services in display order.
export async function getPublicServices() {
  const payload = await db()
  const { docs } = await payload.find({ collection: 'services', sort: 'displayOrder', depth: 0, limit: 50 })
  return docs.map((s) => ({
    id: s.id,
    eyebrow: s.eyebrow ?? null,
    title: s.title,
    price: s.price ?? null,
    description: s.description ?? null,
    features: (s.features ?? []).map((f) => f.feature),
    depositAmount: s.depositAmount ?? null,
  }))
}

// All testimonials, matching /testimonials.
export async function getPublicTestimonials() {
  const payload = await db()
  const { docs } = await payload.find({ collection: 'testimonials', sort: 'displayOrder', depth: 1, limit: 200 })
  return docs.map((t) => {
    const photo = t.photo && typeof t.photo === 'object' ? (t.photo as Photo) : null
    return {
      id: t.id,
      sessionType: t.sessionType ?? null,
      clientName: t.clientName,
      quote: t.quote,
      photoUrl: photo?.sizes?.card?.url ?? photo?.sizes?.thumbnail?.url ?? photo?.url ?? null,
      photoWidth: photo?.sizes?.card?.width ?? photo?.sizes?.thumbnail?.width ?? photo?.width ?? null,
      photoHeight: photo?.sizes?.card?.height ?? photo?.sizes?.thumbnail?.height ?? photo?.height ?? null,
    }
  })
}

const CAT_ORDER = ['style-guide', 'portrait-sessions', 'weddings', 'behind-the-lens', 'client-education']

// Published posts, newest first, in the shape BlogClient takes, plus the categories in use.
export async function getPublicPosts() {
  const payload = await db()
  const { docs } = await payload.find({
    collection: 'posts',
    where: publicPostsWhere(),
    sort: '-publishedAt',
    depth: 1,
    limit: 200,
  })
  const posts = docs.map((p) => ({
    id: p.id,
    title: p.title,
    slug: typeof p.slug === 'string' ? p.slug : '',
    publishedAt: p.publishedAt ?? null,
    category: p.category ?? null,
    excerpt: p.excerpt ?? null,
    coverImage: publicCover(p.coverImage),
  }))
  const categories = CAT_ORDER.filter((c) => posts.some((p) => p.category === c))
  return { posts, categories }
}

// Album cards for one category: cover, a few preview thumbnails, title and photo count.
export async function getPublicAlbums(category: unknown) {
  if (!isCategory(category)) return []
  const payload = await db()
  const { docs } = await payload.find({
    collection: 'galleries',
    where: { and: [{ category: { equals: category } }, { status: { not_equals: 'draft' } }] },
    sort: 'displayOrder',
    depth: 1,
    limit: 100,
  })
  // Password-protected and expired galleries are gated on their own page, so
  // listing their title, cover, and preview thumbnails here would defeat it.
  return docs.filter(isGalleryPubliclyVisible).map((gallery) => {
    const cover = typeof gallery.coverPhoto === 'object' && gallery.coverPhoto !== null ? (gallery.coverPhoto as Photo) : null
    const previewUrls = (Array.isArray(gallery.photos) ? gallery.photos.slice(0, 5) : [])
      .map((item) => {
        const p = typeof item.photo === 'object' && item.photo !== null ? (item.photo as Photo) : null
        return p?.sizes?.card?.url ?? p?.url ?? null
      })
      .filter((u): u is string => u !== null)
    return {
      id: gallery.id,
      slug: gallery.slug ?? '',
      title: gallery.title,
      coverUrl: cover?.sizes?.card?.url ?? cover?.url ?? null,
      coverAlt: usableAlt(cover?.alt) ?? gallery.title,
      previewUrls,
      photoCount: Array.isArray(gallery.photos) ? gallery.photos.length : 0,
    }
  })
}

// Photos for one category. `all` means every category, not every photo: a photo with no
// category is library staging (untagged uploads, texture assets) and is never public.
export async function getPortfolioPhotos(category: unknown) {
  const wantsAll = category === 'all'
  if (!wantsAll && !isCategory(category)) return []
  const payload = await db()
  // Photos that only live in a draft, password-protected, or expired client gallery must
  // never be listed just because they carry a category.
  const privateIds = await getPrivateOnlyPhotoIds(payload)
  const { docs } = await payload.find({
    collection: 'photos',
    where: excludePhotoIds(
      isCategory(category) ? { category: { equals: category } } : { category: { in: [...CATEGORIES] } },
      privateIds,
    ),
    sort: 'displayOrder',
    depth: 0,
    limit: 500,
  })
  return docs
    .filter((p) => p.url)
    .map((p) => {
      const photo = p as Photo
      return {
        id: String(photo.id),
        title: photo.title,
        alt: usableAlt(photo.alt),
        caption: photo.caption ?? null,
        imageUrl: photo.sizes?.card?.url ?? photo.url ?? null,
        fullUrl: photo.sizes?.full?.url ?? photo.sizes?.hero?.url ?? photo.url ?? null,
      }
    })
}

// A Freebie sign-up with no guide link would take an address and send nothing. This mirrors
// /api/subscribe's own rule and answers only yes or no: the link never leaves the server.
export async function isFreebieReady(): Promise<boolean> {
  const payload = await db()
  // Only the one column: the home page is built with this, and a preview build shares
  // the live database, which does not have a newly added setting until main is built.
  const site = await payload.findGlobal({ slug: 'site-config', select: { freebieUrl: true } })
  const link = (site.freebieUrl ?? '').trim()
  return Boolean(link) && isSafeLink(link)
}

// The forms' earliest and latest session dates. Never throws: a form with the usual limits
// still works, and the contact route checks the real ones when it is sent.
export async function getBookingDateBounds() {
  try {
    const payload = await db()
    const settings = await payload.findGlobal({ slug: 'booking-settings' })
    return computeBookingDateBounds({
      minLeadTimeHours: typeof settings?.minLeadTimeHours === 'number' ? settings.minLeadTimeHours : undefined,
      maxBookingMonths: typeof settings?.maxBookingMonths === 'number' ? settings.maxBookingMonths : undefined,
    })
  } catch {
    return computeBookingDateBounds()
  }
}

// Her away message, so someone about to write knows before they send. A form without it still works.
export async function getAwayNotice() {
  try {
    const payload = await db()
    const availability = await payload.findGlobal({ slug: 'availability' })
    return getContactNotice(availability?.blockedRanges ?? [])
  } catch {
    return null
  }
}
