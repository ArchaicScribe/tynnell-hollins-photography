import type { Viewport } from 'next'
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
import '../(site)/globals.css'
import '../(site)/styles/tokens.css'
import { getSiteDesign, themeToCssVars } from '@/app/lib/siteDesign'

// The colour phones tint their address bar with: the page background set in Design.
export async function generateViewport(): Promise<Viewport> {
  const theme = await getSiteDesign()
  return { themeColor: theme.colorBg }
}

// The same faces and design settings as the rest of the site, so the landing page
// matches it and follows changes made in /design.
export default async function ComingSoonLayout({ children }: { children: React.ReactNode }) {
  const theme = await getSiteDesign()

  return (
    <html
      lang="en"
      className={`${tangerine.variable} ${poppinsHeading.variable} ${poppinsBody.variable} ${abrilFatface.variable} ${cormorant.variable} ${barlow.variable} ${jost.variable} ${parisienne.variable} ${birthstone.variable}`}
    >
      {/* A plain <style> in <head>, as in the (site) layout, so it overrides tokens.css. */}
      <head>
        <style dangerouslySetInnerHTML={{ __html: `:root {\n  ${themeToCssVars(theme)}\n}` }} />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  )
}
