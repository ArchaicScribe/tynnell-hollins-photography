import type { MetadataRoute } from 'next'
import { getSiteDesign } from '@/app/lib/siteDesign'
import { getSiteConfig } from '@/app/lib/siteConfig'

// Read from the database on each request, like the rest of the site's look: a manifest built
// once at deploy time would keep the old colours after a change in Design.
export const dynamic = 'force-dynamic'

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const [theme, site] = await Promise.all([getSiteDesign(), getSiteConfig()])
  return {
    name: site.title,
    short_name: 'TH Photography',
    description:
      'Albuquerque, New Mexico wedding and portrait photographer capturing authentic, timeless moments.',
    start_url: '/',
    display: 'browser',
    background_color: theme.colorBg,
    theme_color: theme.colorBg,
    icons: [
      {
        src: '/favicon.ico',
        sizes: 'any',
        type: 'image/x-icon',
      },
    ],
  }
}
