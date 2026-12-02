import type { Metadata, Viewport } from 'next'
import {
  tangerine,
  poppinsHeading,
  poppinsBody,
  abrilFatface,
  cormorant,
  barlow,
  jost,
  parisienne,
  birthstone,
} from '@/app/fonts/fonts'
import './globals.css'
import './styles/tokens.css'
import Navbar from '../components/Navbar/Navbar'
import Footer from '../components/Footer/Footer'
import { PageFade } from '../components/PageFade/PageFade'
import { getBuilderNavLinks } from '@/app/lib/nav'
import { getSiteDesign, themeToCssVars } from '@/app/lib/siteDesign'
import { getSiteConfig } from '@/app/lib/siteConfig'
import { CANONICAL_URL } from '@/app/lib/constants'
import { DesignPreviewBridge } from '../components/DesignPreviewBridge'
import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'

// Favicon (TYN-321) is the one piece of metadata that depends on the
// SiteDesign global, so this can't stay a static `metadata` export - Next.js
// only allows one or the other per layout. getSiteDesign() is wrapped in
// React's cache(), so this and the layout body's own call share one DB read.
export async function generateMetadata(): Promise<Metadata> {
  const [theme, site] = await Promise.all([getSiteDesign(), getSiteConfig()])
  return {
    metadataBase: new URL(CANONICAL_URL),
    // "./" makes each page name its own address as the canonical one.
    alternates: { canonical: './' },
    // The template is what lets every child route set a bare title ("Blog")
    // and still get the business name appended. Child routes that spell the
    // business name out themselves would double it.
    title: {
      default: site.title,
      template: `%s | ${site.title}`,
    },
    description:
      'Albuquerque, New Mexico wedding and portrait photographer. Tynnell Hollins captures authentic, timeless moments for couples, families, and engagements.',
    // No explicit `images` here on purpose. Setting them overrides the
    // opengraph-image file convention, which is what actually generates the
    // share card. That override is why every share preview kept showing the
    // static public/og-image.jpg, a charcoal card from before the Rising Roots
    // palette landed, while app/(site)/opengraph-image.tsx sat unused.
    //
    // With these removed, the generated route wins and the card tracks
    // SiteDesign and SiteConfig automatically. Twitter falls back to og:image
    // when twitter:image is absent, so the card still resolves.
    openGraph: {
      type: 'website',
      siteName: site.title,
      locale: 'en_US',
    },
    twitter: {
      card: 'summary_large_image',
    },
    robots: {
      index: true,
      follow: true,
    },
    // Falls back to the app/favicon.ico file convention when no custom
    // favicon has been set - only override when a real value exists.
    ...(theme.faviconUrl ? { icons: { icon: theme.faviconUrl } } : {}),
  }
}

// The colour phones tint their address bar with: the page background set in Design.
export async function generateViewport(): Promise<Viewport> {
  const theme = await getSiteDesign()
  return { themeColor: theme.colorBg }
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const [builderLinks, theme, site] = await Promise.all([
    getBuilderNavLinks(),
    getSiteDesign(),
    getSiteConfig(),
  ])

  return (
    <html
      lang="en"
      className={`${tangerine.variable} ${poppinsHeading.variable} ${poppinsBody.variable} ${abrilFatface.variable} ${cormorant.variable} ${barlow.variable} ${jost.variable} ${parisienne.variable} ${birthstone.variable}`}
      data-animations={theme.animationsEnabled ? undefined : 'off'}
    >
      {/* Site-wide theme (TYN-314), read fresh on every request from the
          Design editor's saved settings - layers on top of tokens.css's
          hardcoded defaults so an unsaved/missing global never breaks
          styling (getSiteDesign falls back to those same defaults).
          It must sit inside <head>: a <style> directly in <html> is invalid,
          the browser moves it, and the DOM no longer matches what React
          rendered (hydration mismatch). Keep it a plain <style> (no
          `precedence`/`href`) so React writes it after Next's stylesheets
          and it keeps overriding tokens.css. */}
      <head>
        <style dangerouslySetInnerHTML={{ __html: `:root {\n  ${themeToCssVars(theme)}\n}` }} />
      </head>
      <body suppressHydrationWarning>
        <a href="#main-content" className="skipLink">Skip to content</a>
        <Navbar builderLinks={builderLinks} logoUrl={theme.logoUrl} siteTitle={site.title} menuCards={site.menuCards} />
        <div id="main-content" tabIndex={-1}><PageFade>{children}</PageFade></div>
        <Footer logoUrl={theme.logoUrl} />
        <DesignPreviewBridge />
        {/* No consent gate (TYN-27, investigated): Vercel Web Analytics and Speed
            Insights are cookieless by design - no persistent identifiers, no
            cross-site tracking, no PII collected - so no GDPR consent banner
            is required for this specific tooling. Revisit if any future
            analytics tool is added that does use cookies/fingerprinting. */}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  )
}