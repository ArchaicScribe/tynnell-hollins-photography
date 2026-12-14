import { buildConfig } from 'payload'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { s3Storage } from '@payloadcms/storage-s3'
import { Resend } from 'resend'
import sharp from 'sharp'
import path from 'path'
import type { EventEmitter } from 'node:events'
import { fileURLToPath } from 'url'

import { Users } from './collections/Users'
import { Photos } from './collections/Photos'
import { Galleries } from './collections/Galleries'
import { Testimonials } from './collections/Testimonials'
import { Services } from './collections/Services'
import { Posts } from './collections/Posts'
import { HeroSlides } from './globals/HeroSlides'
import { AboutPage } from './globals/AboutPage'
import { SiteConfig } from './globals/SiteConfig'
import { SiteDesign } from './globals/SiteDesign'
import { BookingSettings } from './globals/BookingSettings'
import { Availability } from './globals/Availability'
import { GalleryPresets } from './globals/GalleryPresets'
import { EmailTemplates } from './globals/EmailTemplates'
import { Pages } from './collections/Pages'
import { Projects } from './collections/Projects'
import { FavoriteLists } from './collections/FavoriteLists'
import { Inquiries } from './collections/Inquiries'
import { sendPayloadEmail } from './app/lib/payloadEmail'
import { CONTACT_EMAIL } from './app/lib/constants'
import { trustedOrigins } from './app/lib/siteOrigins'
import { logRefusedRequest, withSecurityLog } from './app/lib/securityLog'
import { verifiedConnectionString, watchIdleConnections } from './app/lib/database'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

const FROM_NAME = 'Tynnell Hollins Photography'
// Must be on the domain Resend has verified, so not the studio inbox setting.
const FROM_ADDRESS = CONTACT_EMAIL

export default buildConfig({
  email: ({ payload }) => {
    const resend = new Resend(process.env.RESEND_API_KEY)
    return {
      name: 'resend',
      defaultFromName: FROM_NAME,
      defaultFromAddress: FROM_ADDRESS,
      sendEmail: (message) => sendPayloadEmail(resend, message, payload.logger),
    }
  },
  admin: {
    importMap: {
      baseDir: path.resolve(dirname),
    },
    theme: 'dark',
    suppressHydrationWarning: true,
    // The browser tab on the sign-in and account screens: her name and icon, not Payload's.
    meta: {
      titleSuffix: ' - Tynnell Hollins Photography',
      icons: [
        { rel: 'icon', url: '/favicon.ico' },
        { rel: 'apple-touch-icon', url: '/apple-icon.png' },
      ],
      // Without these a shared sign-in link describes the software underneath, not the studio.
      description: 'Studio sign-in for Tynnell Hollins Photography.',
      defaultOGImageType: 'off',
      openGraph: { siteName: 'Tynnell Hollins Photography', description: 'Studio sign-in for Tynnell Hollins Photography.' },
    },
    // Default is 'gravatar', which would require allowing a third-party image
    // host in the CSP just for an optional avatar (TYN-301). Not worth it.
    avatar: 'default',
    // Live Preview pane (TYN-200). Same-origin embedded site, so a relative
    // path resolves to the public page and is allowed by X-Frame-Options:
    // SAMEORIGIN. Saves are reflected immediately via revalidatePath hooks on
    // the Galleries collection and About Page global. (During Coming Soon mode,
    // the middleware lets logged-in admins through so the pane shows the real
    // page rather than the coming-soon screen.)
    livePreview: {
      url: ({ data, collectionConfig, globalConfig }) => {
        if (globalConfig?.slug === 'about-page') return '/about'
        if (collectionConfig?.slug === 'galleries') {
          return typeof data?.slug === 'string' && data.slug
            ? `/portfolio/${data.slug}`
            : '/portfolio'
        }
        return '/'
      },
      collections: ['galleries'],
      globals: ['about-page'],
      breakpoints: [
        { label: 'Mobile', name: 'mobile', width: 390, height: 844 },
        { label: 'Tablet', name: 'tablet', width: 768, height: 1024 },
        { label: 'Desktop', name: 'desktop', width: 1440, height: 900 },
      ],
    },
    components: {
      providers: ['./components/admin/ForcePasswordChange#ForcePasswordChange'],
      beforeLogin: ['./components/admin/GoogleSignInButton#GoogleSignInButton'],
      Nav: './components/admin/EmptyNav#EmptyNav',
      actions: ['./components/admin/BackToStudio#BackToStudio'],
      graphics: {
        Logo: './components/admin/AdminLogo#AdminLogo',
        Icon: './components/admin/AdminIcon#AdminIcon',
      },
      views: {
        dashboard: {
          Component: './components/admin/Dashboard#Dashboard',
        },
      },
    },
  },
  sharp,
  // Sign-ins, account changes and deletions leave a "[security]" line in the logs.
  collections: [Users, Photos, Galleries, Testimonials, Services, Posts, Pages, Projects, FavoriteLists, Inquiries].map(withSecurityLog),
  hooks: { afterError: [logRefusedRequest] },
  globals: [HeroSlides, AboutPage, SiteConfig, SiteDesign, BookingSettings, Availability, GalleryPresets, EmailTemplates],
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || '',
  csrf: trustedOrigins(),
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    // The schema belongs to scripts/migrate-db.mjs alone. Left on, any run outside production
    // would reshape the database it is pointed at, which locally is the live one.
    push: false,
    pool: {
      connectionString: verifiedConnectionString(process.env.DATABASE_URI || ''),
      ssl: { rejectUnauthorized: true },
    },
  }),
  onInit: (payload) => watchIdleConnections((payload.db as unknown as { pool: EventEmitter }).pool),
  plugins: [
    s3Storage({
      collections: {
        photos: {
          generateFileURL: ({ filename }) => {
            const base = process.env.R2_PUBLIC_URL ?? 'https://pub-db2dd9a6665142e4adcd4f822fbe2683.r2.dev'
            return `${base}/${filename}`
          },
        },
      },
      bucket: process.env.R2_BUCKET ?? 'tynnell-hollins-photos',
      config: {
        endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: process.env.R2_ACCESS_KEY_ID ?? '',
          secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? '',
        },
        region: 'auto',
        forcePathStyle: true,
      },
    }),
  ],
})
