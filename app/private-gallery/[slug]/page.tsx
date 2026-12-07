// Before launch, proxy.ts serves a visitor's /portfolio/<gallery> from here. Only password
// protected galleries open. Everything else shows the coming soon page.
import { redirect } from 'next/navigation'
import { getSiteConfig } from '@/app/lib/siteConfig'
import { findGallery, isGallerySlug, renderAlbum } from '@/app/(site)/portfolio/[slug]/renderAlbum'

// Whether someone has entered the password is only known per request.
export const dynamic = 'force-dynamic'

export default async function PrivateGalleryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const gallery = isGallerySlug(slug) ? await findGallery(slug) : undefined
  if (!gallery || gallery.status === 'draft' || !gallery.isPasswordProtected) redirect('/')

  const { title, email } = await getSiteConfig()
  return renderAlbum(slug, gallery, { studio: { title, email } })
}
