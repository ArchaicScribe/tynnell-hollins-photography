import { cache } from 'react'
import { notFound, permanentRedirect } from 'next/navigation'
import type { Metadata } from 'next'
import { getPayload } from 'payload'
import { Render } from '@measured/puck/rsc'
import payloadConfig from '@payload-config'
import { config as puckConfig } from '@/app/builder/puck.config'
import { resolveBlockData } from '@/app/builder/resolveBlockData'
import { isPreviewMode, pageRenderData } from '@/app/lib/builderPreview'
import { PAGE_DESCRIPTIONS } from '@/app/constants/pageDescriptions'

// Public render of a builder page (TYN-216). This catch-all only handles slugs
// NOT already owned by an explicit route (/, /about, /portfolio, ...): Next.js
// route precedence gives static and specific dynamic routes priority over this
// catch-all, so existing pages are never shadowed. Unknown/unpublished slugs
// fall through to notFound().
//
// ISR instead of force-dynamic (TYN-290): this page has no cookie/session
// logic, unlike the gallery pages. The builder's save/delete/rename routes
// call revalidatePath for the affected slug, so edits go live immediately;
// the 120s window (matching the homepage's ISR interval) is just a backstop.
export const revalidate = 120

// cache() dedupes the lookup across generateMetadata + the page body within a
// single request render, so a published-page view hits the DB once, not twice.
const findPublishedPage = cache(async (path: string) => {
  const payload = await getPayload({ config: payloadConfig })
  const preview = await isPreviewMode()
  const { docs } = await payload.find({
    collection: 'pages',
    where: preview
      ? { slug: { equals: path } }
      : { and: [{ slug: { equals: path } }, { published: { equals: true } }] },
    limit: 1,
    depth: 0,
  })
  return docs[0] ?? null
})

// Give each published page its own browser-tab + search title (TYN-231). The
// (site) layout's title template appends " | Tynnell Hollins Photography".
export async function generateMetadata({ params }: { params: Promise<{ slug: string[] }> }): Promise<Metadata> {
  const { slug } = await params
  const page = await findPublishedPage(slug.join('/'))
  if (!page) return {}
  // Spread so the key is absent for an unlisted page, which then keeps the site description.
  const description = PAGE_DESCRIPTIONS[page.slug ?? '']
  return { title: page.title, ...(description && { description }) }
}

export default async function BuilderPublicPage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params
  const page = await findPublishedPage(slug.join('/'))
  if (!page) notFound()
  // The home page and promoted pages live at their real address; their own page address
  // would be a duplicate in search results. Preview already opens the real address.
  if (page.isHomepage) permanentRedirect('/')
  if (page.promotedRoute && page.promotedRoute !== page.slug) permanentRedirect(`/${page.promotedRoute}`)

  const data = await pageRenderData(page)
  // See app/(site)/page.tsx's comment on resolveBlockData - same reasoning here.
  return <Render config={puckConfig} data={await resolveBlockData(data)} />
}
