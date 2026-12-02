import type { ReactNode } from 'react'
// Same fonts + design tokens as app/(site)/layout.tsx - not app/builder's
// Archivo/Roboto Mono setup. The whole point of this editor is that its canvas
// IS the real blog post, so it needs the site's actual typography and colours.
// That means every font family (the Design settings can pick any of them) and the
// values saved in Design written onto the page, as the public layout does:
// tokens.css alone only holds the old dark fallbacks.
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
import '../(site)/styles/tokens.css'
import { getSiteDesign, themeToCssVars } from '@/app/lib/siteDesign'

export const metadata = { title: 'Blog Editor' }

// Chrome-free root layout (no site nav/footer) - same top-level-route pattern
// as app/builder/layout.tsx and app/photo-library/layout.tsx.
export default async function BlogEditorLayout({ children }: { children: ReactNode }) {
  const theme = await getSiteDesign()
  return (
    <html
      lang="en"
      className={`${tangerine.variable} ${poppinsHeading.variable} ${poppinsBody.variable} ${abrilFatface.variable} ${cormorant.variable} ${barlow.variable} ${jost.variable} ${parisienne.variable} ${birthstone.variable}`}
    >
      {/* Inside <head>, as in the public layout: a <style> directly in <html> is invalid HTML. */}
      <head>
        <style dangerouslySetInnerHTML={{ __html: `:root {\n  ${themeToCssVars(theme)}\n}` }} />
      </head>
      <body style={{ margin: 0, background: 'var(--color-bg)', fontFamily: 'var(--font-body)' }} suppressHydrationWarning>
        {children}
      </body>
    </html>
  )
}
