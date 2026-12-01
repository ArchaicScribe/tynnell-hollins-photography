import type { Metadata } from 'next'
import { cache } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { RichText } from '@payloadcms/richtext-lexical/react'
import type { SerializedEditorState } from 'lexical'
import { getPayload } from 'payload'
import { Render } from '@measured/puck/rsc'
import config from '@payload-config'
import { config as puckConfig } from '@/app/builder/puck.config'
import { resolveBlockData } from '@/app/builder/resolveBlockData'
import type { Photo } from '@/payload-types'
import JsonLd from '@/app/components/JsonLd/JsonLd'
import { getSiteConfig, type SiteConfigData } from '@/app/lib/siteConfig'
import { isPreviewMode, pageRenderData } from '@/app/lib/builderPreview'
import { excludePhotoIds, getPrivateOnlyPhotoIds } from '@/app/lib/galleryVisibility'
import SpecialtyReveal from './SpecialtyReveal'
import styles from './page.module.css'
import { PAGE_DESCRIPTIONS } from '@/app/constants/pageDescriptions'

// About content rarely changes - revalidate every 2 minutes
export const revalidate = 120

const getAboutData = cache(async () => {
  const payload = await getPayload({ config })
  return payload.findGlobal({ slug: 'about-page', depth: 1 })
})

// The DEFAULT_VALUES fallback has no photo of its own - fetch one representative
// photo per matching category (same "featured, else most recent" pattern
// portfolio/page.tsx already uses for its category tiles) so the click-to-reveal
// interaction (TYN-345) isn't empty before Tynnell has entered her own values.
const resolveFallbackSpecialtyPhotos = cache(async (): Promise<AboutValue[]> => {
  const payload = await getPayload({ config })
  const privateIds = await getPrivateOnlyPhotoIds(payload)
  return Promise.all(
    DEFAULT_VALUES.map(async (value) => {
      const category = FALLBACK_CATEGORY_BY_HEADING[value.heading]
      if (!category) return value
      const { docs: featured } = await payload.find({
        collection: 'photos',
        where: { and: [{ category: { equals: category } }, { featured: { equals: true } }] },
        sort: '-updatedAt',
        limit: 1,
        depth: 0,
      })
      const photo = featured[0] ?? (
        await payload.find({ collection: 'photos', where: excludePhotoIds({ category: { equals: category } }, privateIds), sort: 'displayOrder', limit: 1, depth: 0 })
      ).docs[0]
      const p = photo as Photo | undefined
      return { ...value, photoUrl: p?.sizes?.card?.url ?? p?.url ?? null }
    })
  )
})

// A builder page can be promoted to replace this real route (same idea as
// isHomepage's promotion of "/", generalized - see collections/Pages.ts).
// Shared via cache() so generateMetadata and the page body see one DB read.
const getPromotedAboutPage = cache(async () => {
  const payload = await getPayload({ config })
  const preview = await isPreviewMode()
  const { docs } = await payload.find({
    collection: 'pages',
    where: preview
      ? { promotedRoute: { equals: 'about' } }
      : { and: [{ promotedRoute: { equals: 'about' } }, { published: { equals: true } }] },
    limit: 1,
    depth: 0,
  })
  return docs[0] ?? null
})

export async function generateMetadata(): Promise<Metadata> {
  const promoted = await getPromotedAboutPage()
  if (promoted) {
    return { title: promoted.title, description: PAGE_DESCRIPTIONS.about }
  }

  const about = await getAboutData()
  const headshotPhoto = typeof about?.headshot === 'object' && about.headshot !== null
    ? about.headshot as Photo
    : null
  const ogImageUrl = headshotPhoto?.sizes?.hero?.url ?? headshotPhoto?.url ?? null

  return {
    title: 'About',
    description: PAGE_DESCRIPTIONS.about,
    ...(ogImageUrl && {
      openGraph: { images: [{ url: ogImageUrl, alt: 'Tynnell Hollins' }] },
      twitter: { images: [ogImageUrl] },
    }),
  }
}

type AboutValue = {
  heading: string
  body?: string
  photoUrl?: string | null
}

const DEFAULT_VALUES: AboutValue[] = [
  { heading: 'Weddings' },
  { heading: 'Engagements' },
  { heading: 'Portraits' },
  { heading: 'Family Sessions' },
  { heading: 'Maternity' },
  { heading: 'Events' },
]

// TYN-345: the fallback list above has no photo field of its own (unlike
// about.values, which now carries an optional `photo` per item) - these
// headings happen to line up with real Photos categories, so the fallback
// state still gets a representative photo per item instead of shipping
// with the click-to-reveal interaction visibly doing nothing.
const FALLBACK_CATEGORY_BY_HEADING: Record<string, string> = {
  Weddings: 'weddings',
  Portraits: 'portraits',
  'Family Sessions': 'families',
}

// Static Person schema used for the promoted (Puck) branch - deliberately not
// derived from the about-page global or any Puck block props (no "schema-
// aware block" convention exists in this codebase). Kept separate from the
// hardcoded branch's personSchema below, which additionally includes the
// live headshot image.
const promotedPersonSchema = (site: SiteConfigData) => ({
  '@context': 'https://schema.org',
  '@type': 'Person',
  name: 'Tynnell Hollins',
  jobTitle: 'Photographer',
  url: 'https://www.tynnellhollinsphotography.com/about',
  sameAs: [site.instagramUrl].filter(Boolean),
  worksFor: {
    '@type': 'LocalBusiness',
    name: site.title,
    url: 'https://www.tynnellhollinsphotography.com',
  },
  knowsAbout: ['Wedding Photography', 'Portrait Photography', 'Family Photography', 'Engagement Photography', 'Maternity Photography'],
  address: {
    '@type': 'PostalAddress',
    addressLocality: 'Albuquerque',
    addressRegion: 'NM',
    addressCountry: 'US',
  },
})

export default async function AboutPage() {
  const [promoted, site] = await Promise.all([getPromotedAboutPage(), getSiteConfig()])
  if (promoted) {
    const data = await pageRenderData(promoted)
    return (
      <>
        <JsonLd data={promotedPersonSchema(site)} />
        <Render config={puckConfig} data={await resolveBlockData(data)} />
      </>
    )
  }

  const about = await getAboutData()

  const headshotPhoto = typeof about?.headshot === 'object' && about.headshot !== null
    ? about.headshot as Photo
    : null
  const headshotHeroUrl = headshotPhoto?.sizes?.hero?.url ?? headshotPhoto?.url ?? null
  const headshotUrl = headshotPhoto?.sizes?.card?.url ?? headshotPhoto?.url ?? null

  type RawValue = { heading?: string | null; body?: string | null; photo?: Photo | number | null }
  const specialties: AboutValue[] = about?.values?.length
    ? about.values.map((v: RawValue) => ({
        heading: v.heading ?? '',
        body: v.body ?? undefined,
        photoUrl: typeof v.photo === 'object' && v.photo !== null
          ? (v.photo.sizes?.card?.url ?? v.photo.url ?? null)
          : null,
      }))
    : await resolveFallbackSpecialtyPhotos()

  const personSchema = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: 'Tynnell Hollins',
    jobTitle: 'Photographer',
    url: 'https://www.tynnellhollinsphotography.com/about',
    sameAs: [site.instagramUrl].filter(Boolean),
    worksFor: {
      '@type': 'LocalBusiness',
      name: 'Tynnell Hollins Photography',
      url: 'https://www.tynnellhollinsphotography.com',
    },
    knowsAbout: ['Wedding Photography', 'Portrait Photography', 'Family Photography', 'Engagement Photography', 'Maternity Photography'],
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Albuquerque',
      addressRegion: 'NM',
      addressCountry: 'US',
    },
    ...(headshotUrl && { image: headshotUrl }),
  }

  return (
    <main className={styles.main}>
      <JsonLd data={personSchema} />

      {/* Hero */}
      <section className={styles.hero}>
        {headshotHeroUrl && (
          <Image
            src={headshotHeroUrl}
            alt="Tynnell Hollins"
            fill
            priority
            sizes="100vw"
            quality={90}
            className={styles.heroImg}
          />
        )}
        <div className={styles.heroOverlay} />
        <div className={styles.heroContent}>
          <p className={styles.eyebrow}>About</p>
          <h1 className={styles.heroHeading}>Tynnell Hollins</h1>
          <p className={styles.heroSub}>The Woman Behind the Lens</p>
        </div>
      </section>

      {/* Story */}
      <section className={styles.story}>
        <div className={styles.storyImage}>
          <div className={styles.headshotSlot}>
            {headshotUrl ? (
              <Image
                src={headshotUrl}
                alt={about?.headshotAlt ?? 'Tynnell Hollins'}
                fill
                priority
                sizes="(max-width: 768px) 100vw, 50vw"
                quality={90}
                className={styles.headshotImg}
              />
            ) : (
              <span className={styles.placeholderLabel}>Photographer portrait</span>
            )}
          </div>
        </div>
        <div className={styles.storyContent}>
          <p className={styles.sectionEyebrow}>My Story</p>
          <h2 className={styles.sectionHeading}>Where It All Began</h2>
          {about?.bio ? (
            <div className={styles.bioBody}>
              <RichText data={about.bio as SerializedEditorState} />
            </div>
          ) : (
            <>
              <p className={styles.bodyText}>
                Based in New Mexico, Tynnell Hollins has spent years learning to
                see the world the way a camera does. Not just the posed, polished
                moments, but the ones in between. The glance across the aisle.
                The way a parent holds their child like they never want to let go.
              </p>
              <p className={styles.bodyText}>
                Photography found Tynnell before she found it. What started as a
                curiosity became a calling. A way to slow time down and give
                people something permanent to hold onto. Every session is
                approached with the same quiet intention: to be present, to
                listen, and to let the moment lead.
              </p>
            </>
          )}
        </div>
      </section>

      {/* Philosophy */}
      <section className={styles.philosophy} aria-label="My Approach">
        <p className={styles.sectionEyebrow}>My Approach</p>
        <blockquote className={styles.philosophyQuote}>
          {about?.tagline ??
            "I don’t just take photographs. I preserve the in-between moments. The laugh before the kiss. The tear that falls before you even know it’s there."}
        </blockquote>
        <p className={styles.philosophyBody}>
          {"Whether it’s a wedding of three hundred or an intimate session for two, the goal is always the same: images that feel like a memory rather than a photograph. Warm, honest, and undeniably yours."}
        </p>
      </section>

      {/* Specialties */}
      <section className={styles.specialties}>
        <p className={styles.sectionEyebrow}>What I Shoot</p>
        <h2 className={styles.sectionHeading}>
          {"Capturing Life’s Most"}<br />Meaningful Moments
        </h2>
        <SpecialtyReveal items={specialties} />
      </section>

      {/* CTA */}
      <section className={styles.cta}>
        <p className={styles.sectionEyebrow}>{"Let’s Work Together"}</p>
        <h2 className={styles.ctaHeading}>
          Ready to Create<br />Something Beautiful?
        </h2>
        <p className={styles.ctaBody}>
          {"I’d love to hear about your story and how I can help you preserve it."}
        </p>
        <Link href="/contact" className={styles.ctaBtn}>Book a Session</Link>
      </section>

    </main>
  )
}
