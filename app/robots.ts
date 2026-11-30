import { MetadataRoute } from 'next'
import { CANONICAL_URL } from '@/app/lib/constants'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/builder', '/api/', '/gallery-editor'],
    },
    sitemap: `${CANONICAL_URL}/sitemap.xml`,
  }
}
