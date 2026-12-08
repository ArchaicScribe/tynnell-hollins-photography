import { getPayload } from 'payload'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import payloadConfig from '@payload-config'
import type { Photo } from '@/payload-types'
import { StudioClient } from './StudioClient'
import { homeAndAboutLinks } from '@/app/lib/homeAndAboutLinks'

export const dynamic = 'force-dynamic'

export default async function StudioPage() {
  const payload = await getPayload({ config: payloadConfig })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user) redirect('/admin/login')

  const [galleriesRes, photosRes, pagesRes] = await Promise.all([
    payload.find({ collection: 'galleries', limit: 6, sort: '-updatedAt', depth: 1 }),
    payload.find({ collection: 'photos', limit: 8, sort: '-updatedAt', depth: 0 }),
    payload.find({ collection: 'pages', depth: 0, pagination: false, select: { slug: true, published: true, isHomepage: true, promotedRoute: true } }),
  ])

  const galleries = galleriesRes.docs.map(g => {
    const cover = typeof g.coverPhoto === 'object' && g.coverPhoto !== null ? g.coverPhoto as Photo : null
    return {
      id: g.id,
      title: g.title,
      slug: typeof g.slug === 'string' ? g.slug : null,
      status: g.status ?? 'published',
      photoCount: Array.isArray(g.photos) ? g.photos.length : undefined,
      // The small copy: full-size photos made this screen slow to appear.
      coverPhoto: cover ? { url: cover.sizes?.thumbnail?.url ?? cover.url ?? undefined, filename: cover.filename ?? undefined } : null,
    }
  })

  const photos = (photosRes.docs as Photo[]).map(p => ({
    id: p.id,
    filename: p.filename ?? '',
    url: p.sizes?.thumbnail?.url ?? p.url ?? undefined,
    width: p.width ?? undefined,
    height: p.height ?? undefined,
    updatedAt: p.updatedAt,
  }))

  return (
    <StudioClient
      userName={user.email ?? ''}
      userRole={user.role}
      galleries={galleries}
      photos={photos}
      pageLinks={homeAndAboutLinks(pagesRes.docs)}
    />
  )
}
