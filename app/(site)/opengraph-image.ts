import { getSiteConfig } from '@/app/lib/siteConfig'
import { getSiteDesign } from '@/app/lib/siteDesign'
import { photoSaturation } from '@/app/lib/siteTheme'
import { shareCard } from '@/app/lib/shareCard'

// The picture a link to the site shows once it is open. Before launch the landing
// page has its own (app/coming-soon/opengraph-image.jpg).
//
// Built with the site and rebuilt when Site Settings are saved. The hourly limit is
// a backstop, for instance after the chosen photo could not be reached once.
export const revalidate = 3600

export const alt = 'Tynnell Hollins Photography'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/jpeg'

export default async function Image() {
  const [site, theme] = await Promise.all([getSiteConfig(), getSiteDesign()])
  const picture = await shareCard({
    photoUrl: site.shareImageUrl,
    title: site.title,
    saturation: photoSaturation(theme.photoTreatment),
  })
  return new Response(new Uint8Array(picture), { headers: { 'Content-Type': contentType } })
}
