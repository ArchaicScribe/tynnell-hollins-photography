// A gallery as a visitor gets it: expired, password box or the album. Shared by the page on the
// website and the bare screen a client gets before launch, so both apply the same checks.
import { cookies } from 'next/headers'
import Link from 'next/link'
import { ProtectedImage } from '@/app/components/ProtectedImage/ProtectedImage'
import { getPayload } from 'payload'
import config from '@payload-config'
import type { Gallery, Photo } from '@/payload-types'
import JsonLd from '@/app/components/JsonLd/JsonLd'
import { GalleryViewer, type LightboxPhoto } from './GalleryViewer'
import { GalleryPasswordGate } from './GalleryPasswordGate'
import { GalleryExpiredNotice } from './GalleryExpiredNotice'
import { isGalleryExpired } from '@/app/lib/galleryExpiry'
import { checkGalleryToken, galleryCookieName } from '@/app/lib/galleryAccess'
import { DownloadAllButtonLoader as DownloadAllButton } from './DownloadButtonLoader'
import styles from './page.module.css'
import { usableAlt } from '@/app/lib/photoAlt'
import { getEmptyPages } from '@/app/lib/emptyPages'
import { getSiteConfig } from '@/app/lib/siteConfig'
import { downloadedPhotoIds, downloadLimitOf } from '@/app/lib/galleryDownloads'

export const isGallerySlug = (slug: string) => /^[a-z0-9-]{1,100}$/.test(slug)

export async function findGallery(slug: string): Promise<Gallery | undefined> {
  const payload = await getPayload({ config })
  const { docs } = await payload.find({
    collection: 'galleries',
    where: { slug: { equals: slug } },
    depth: 1,
    limit: 1,
  })
  return docs[0]
}

// The largest display copy. A small export has no large size, and the full original must not be
// sent in its place: it skips the download limit and the watermark. Only a picture too small to
// have any copy is shown as it is.
const largestCopy = (photo: Photo | null) =>
  photo?.sizes?.hero?.url ?? photo?.sizes?.card?.url ?? photo?.sizes?.thumbnail?.url ?? photo?.url ?? null

type Around = {
  // The way back into the website.
  back?: { href: string; text: string }
  // Set while the website is hidden: who to write to, in place of any link into it.
  studio?: { title: string; email: string }
}

export async function renderAlbum(slug: string, gallery: Gallery, { back, studio }: Around) {
  // Expiry gate: independent of password protection - a plain shared
  // gallery can expire too, and there's no point making an already-expired
  // client enter a password only to hit a dead end.
  if (isGalleryExpired(gallery.expiresAt)) {
    return <GalleryExpiredNotice email={studio?.email} />
  }

  // Password gate. Protection switched on with no password set stays locked, not open.
  if (gallery.isPasswordProtected) {
    const cookieStore = await cookies()
    const token = cookieStore.get(galleryCookieName(slug))?.value
    const authed = gallery.password ? checkGalleryToken(slug, gallery.password, token) : false
    if (!authed) {
      return <GalleryPasswordGate slug={slug} studio={studio} />
    }
  }

  const cover = typeof gallery.coverPhoto === 'object' && gallery.coverPhoto !== null
    ? gallery.coverPhoto as Photo
    : null
  // heroPhoto is the full-bleed banner; falls back to coverPhoto when not set.
  const heroRaw = gallery.heroPhoto
  const hero = typeof heroRaw === 'object' && heroRaw !== null ? heroRaw as Photo : cover
  const coverUrl = largestCopy(hero)

  // gallery.photos is an ordered array of { photo: Photo | number } rows
  const rawPhotos: Photo[] = Array.isArray(gallery.photos)
    ? gallery.photos
        .map(item => item.photo)
        .filter((p): p is Photo => typeof p === 'object' && p !== null)
    : []

  const photos: LightboxPhoto[] = rawPhotos.map(p => ({
    id: p.id,
    thumbUrl: p.sizes?.card?.url ?? p.sizes?.thumbnail?.url ?? p.url ?? null,
    fullUrl: p.sizes?.full?.url ?? largestCopy(p),
    alt: usableAlt(p.alt),
    caption: p.caption || null,
  }))

  const taped = gallery.tapedStyle === true
  // Booking is only offered when there is something to book (not on the pre-launch screen).
  const bookable = !studio && !(await getEmptyPages()).includes('/book')
  const allowDownload = gallery.allowDownload === true

  // Shape needed by the download component. The size decides how many files a large gallery takes.
  // The originals' own addresses are left out: downloads go through the checked route.
  const downloadPhotos = allowDownload
    ? rawPhotos.map(p => ({ id: p.id, filename: p.filename ?? null, filesize: p.filesize ?? null }))
    : []

  const limit = allowDownload ? downloadLimitOf(gallery) : null
  const used = limit === null ? [] : await downloadedPhotoIds(await getPayload({ config }), gallery.id)
  // Download All is offered only when everything not yet downloaded fits in what is left.
  const offerAll = allowDownload && (limit === null || downloadPhotos.filter(p => !used.includes(p.id)).length <= limit - used.length)
  // Every photo gets its own download button; the limit, where there is one, is counted as well.
  const downloads = !allowDownload ? undefined : {
    slug: String(gallery.slug),
    limit,
    used,
    // Only shown once a limit is used up.
    studioEmail: limit === null ? '' : studio?.email ?? (await getSiteConfig()).email,
    filenames: Object.fromEntries(downloadPhotos.map(p => [p.id, p.filename ?? `photo-${p.id}.jpg`])),
  }

  const pageUrl = `https://www.tynnellhollinsphotography.com/portfolio/${gallery.slug}`
  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Portfolio', item: 'https://www.tynnellhollinsphotography.com/portfolio' },
      { '@type': 'ListItem', position: 2, name: gallery.title, item: pageUrl },
    ],
  }
  const imageGallerySchema = {
    '@context': 'https://schema.org',
    '@type': 'ImageGallery',
    name: gallery.title,
    description: `${gallery.title}, a ${gallery.category} session by Tynnell Hollins Photography.`,
    url: pageUrl,
    author: { '@type': 'Person', name: 'Tynnell Hollins' },
    ...(coverUrl && { thumbnailUrl: coverUrl }),
    numberOfItems: photos.length,
  }

  return (
    <main className={styles.main}>
      {!studio && <JsonLd data={breadcrumbSchema} />}
      {!studio && <JsonLd data={imageGallerySchema} />}
      {/* Hero */}
      {coverUrl ? (
        <div className={styles.hero} data-nav-hero="">
          <ProtectedImage
            src={coverUrl}
            alt={usableAlt(hero?.alt) ?? gallery.title}
            fill
            priority
            className={styles.heroImage}
            sizes="100vw"
          />
          <div className={styles.heroOverlay}>
            <p className={styles.eyebrow}>{gallery.category}</p>
            <h1 className={styles.heading}>{gallery.title}</h1>
            <p className={styles.photoCount}>{photos.length} photos</p>
          </div>
        </div>
      ) : (
        <div className={styles.heroTextOnly}>
          <p className={styles.eyebrow}>{gallery.category}</p>
          <h1 className={styles.headingDark}>{gallery.title}</h1>
          <p className={styles.photoCountDark}>{photos.length} photos</p>
        </div>
      )}

      {/* Back link + photo grid (with lightbox) */}
      <div className={styles.content}>
        {(back || allowDownload) && (
          <div className={styles.contentHeader}>
            {back && (
              <Link href={back.href} className={styles.back}>
                <span aria-hidden="true">&#8592;</span> {back.text}
              </Link>
            )}
            {offerAll && (
              <DownloadAllButton
                gallerySlug={typeof gallery.slug === 'string' ? gallery.slug : ''}
                galleryTitle={gallery.title}
                photos={downloadPhotos}
              />
            )}
          </div>
        )}
        <GalleryViewer
          photos={photos}
          taped={taped}
          downloads={downloads}
          favorites={gallery.favoritesEnabled === true && typeof gallery.slug === 'string' ? { slug: gallery.slug } : undefined}
        />
      </div>

      {/* CTA */}
      {studio ? (
        <section className={styles.cta}>
          <p className={styles.ctaEyebrow}>{studio.title}</p>
          <div className={styles.ctaActions}>
            <a href={`mailto:${studio.email}`} className={styles.ctaBtnSecondary}>Get in touch</a>
          </div>
        </section>
      ) : (
        <section className={styles.cta}>
          <p className={styles.ctaEyebrow}>Ready to create yours?</p>
          <h2 className={styles.ctaHeading}>{"Let's capture"}<br />{"your story."}</h2>
          <div className={styles.ctaActions}>
            {bookable && <Link href="/book" className={styles.ctaBtn}>Book a Session</Link>}
            <Link href="/contact" className={bookable ? styles.ctaBtnSecondary : styles.ctaBtn}>Get in touch</Link>
          </div>
        </section>
      )}
    </main>
  )
}
