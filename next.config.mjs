import { withPayload } from '@payloadcms/next/withPayload'
import { legacyRedirects } from './app/constants/redirects.mjs'

// A per-request nonce would let script-src drop 'unsafe-inline', but that
// requires every root layout to call headers() to read it - which forces
// Next.js to opt those routes out of static rendering entirely. This app
// deliberately relies on ISR (TYN-290) for the homepage, about, blog, and
// portfolio index, so a static CSP header is the right tradeoff here:
// 'unsafe-inline' on script-src and style-src, but everything else scoped
// tightly (no eval, no third-party frames/plugins, no unlisted image/font
// hosts). style-src needs 'unsafe-inline' regardless of the nonce question -
// nonces only cover <style> elements/links, not the style={{}} props used
// throughout the admin UI.
const csp = [
  `default-src 'self'`,
  // Cloudflare Turnstile (TYN-357, contact form spam filtering) loads its
  // widget script from challenges.cloudflare.com and renders the challenge
  // itself in an iframe from the same origin (frame-src, below).
  `script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com https://challenges.cloudflare.com`,
  // No Google Fonts origins: every face is self-hosted. The public site uses
  // next/font/local (app/fonts/fonts.ts) and the Payload admin uses @font-face
  // rules pointing at public/fonts/admin (app/(payload)/custom.css). If a
  // font stops rendering after a change here, something reintroduced a remote
  // font rather than this being too strict.
  `style-src 'self' 'unsafe-inline'`,
  `font-src 'self'`,
  `img-src 'self' data: https://pub-db2dd9a6665142e4adcd4f822fbe2683.r2.dev https://media.tynnellhollinsphotography.com`,
  // Direct video files (builder Video block, TYN-330) may be hosted on R2
  // alongside photos, or same-origin.
  `media-src 'self' https://pub-db2dd9a6665142e4adcd4f822fbe2683.r2.dev https://media.tynnellhollinsphotography.com`,
  // R2 uploads PUT directly from the browser to a presigned URL on Cloudflare's
  // S3-compatible endpoint (app/lib/uploadPhoto.ts) - without this, every photo
  // upload sitewide (Photo Library, galleries, blog covers, builder/Design
  // image pickers) is silently blocked by the browser as a CSP violation.
  `connect-src 'self' https://va.vercel-scripts.com https://c5edbede1b4e1c8723a363615b47bb4c.r2.cloudflarestorage.com https://challenges.cloudflare.com`,
  // YouTube/Vimeo embeds for the builder Video block (TYN-330), Google Maps
  // for the builder Map block (TYN-333, plain output=embed iframe, no API
  // key needed), SnapWidget for the builder Instagram Feed block (TYN-335),
  // and Elfsight for the builder TikTok Feed block (TYN-339) - all three
  // "Feed" blocks are third-party embed widgets, avoiding each platform's
  // own API/token maintenance. Each origin must be allow-listed here or the
  // browser silently blocks the embed. The Elfsight entry is a best-effort
  // default (see TikTokFeed's comment in puck.config.tsx) - swap it for
  // whichever provider Tynnell actually uses if it's not Elfsight.
  `frame-src 'self' https://www.youtube.com https://player.vimeo.com https://www.google.com https://snapwidget.com https://apps.elfsight.com https://challenges.cloudflare.com`,
  `frame-ancestors 'self'`,
  `object-src 'none'`,
  `base-uri 'self'`,
  `form-action 'self'`,
].join('; ')

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  experimental: {
    optimizePackageImports: ['swiper'],
  },
  images: {
    // next/image only allows quality values listed here (default: [75]).
    // 90 is used site-wide for photos (ProtectedImage, hero banners - TYN-344)
    // since photography work reads visibly compressed at the default 75,
    // stacked on top of the resize sharp already does at upload time.
    qualities: [75, 90],
    // Default minimumCacheTTL is 60s (TYN-187) - far too short for photos that
    // never change once uploaded. Re-optimizing the same photo against R2
    // every minute on a busy portfolio page is pure waste. A photo's URL only
    // ever changes if the underlying file is replaced (new upload = new id),
    // so a long TTL is safe: one year, matching the immutable-asset convention
    // Vercel already applies to _next/static.
    minimumCacheTTL: 31536000,
    // Photos are served from Cloudflare R2. next/image rejects any remote host
    // not listed here. This block was lost when Sanity (cdn.sanity.io) was
    // removed and must cover the R2 host that now serves every image.
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'pub-db2dd9a6665142e4adcd4f822fbe2683.r2.dev',
      },
      {
        // Pending R2 custom-domain cutover (TYN-144) - allow it now so the
        // migration does not reintroduce the "unconfigured host" break.
        protocol: 'https',
        hostname: 'media.tynnellhollinsphotography.com',
      },
    ],
  },
  async redirects() {
    return [
      ...legacyRedirects,
      {
        source: '/admin/collections/galleries',
        destination: '/gallery-editor',
        permanent: false,
      },
      {
        source: '/admin/collections/galleries/create',
        destination: '/gallery-editor',
        permanent: false,
      },
      {
        source: '/admin/collections/galleries/:id',
        destination: '/gallery-editor/:id',
        permanent: false,
      },
      {
        source: '/admin/globals/site-config',
        destination: '/site-settings',
        permanent: false,
      },
      {
        source: '/admin/globals/gallery-presets',
        destination: '/site-settings',
        permanent: false,
      },
    ]
  },
  async headers() {
    // Files in public/ keep the same address when they change, so they cannot be cached for a
    // year like the hashed files under /_next/static. Without this they are "re-check on every
    // visit", an extra round trip per file for every returning visitor. A day is short enough
    // that a replaced file shows up the next day.
    const publicFileCache = [
      { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' },
    ]
    return [
      { source: '/hero-background.jpg', headers: publicFileCache },
      { source: '/hero-background-1280.jpg', headers: publicFileCache },
      { source: '/fonts/:path*', headers: publicFileCache },
      {
        source: '/:path*',
        headers: [
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()',
          },
          {
            key: 'Content-Security-Policy',
            value: csp,
          },
        ],
      },
    ]
  },
};

export default withPayload(nextConfig)
