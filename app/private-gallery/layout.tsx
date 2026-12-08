// The screen a client's gallery link opens before launch (proxy.ts). It has the site's colours
// and fonts but no menu, footer or anything else of the website.
import type { Metadata } from 'next'
import { siteFontClasses } from '@/app/fonts/siteFontClasses'
import '../(site)/globals.css'
import '../(site)/styles/tokens.css'
import { getSiteDesign, themeToCssVars } from '@/app/lib/siteDesign'

export const metadata: Metadata = { title: 'Private Gallery', robots: { index: false, follow: false } }

export default async function PrivateGalleryLayout({ children }: { children: React.ReactNode }) {
  const theme = await getSiteDesign()
  return (
    <html lang="en" className={siteFontClasses} data-animations={theme.animationsEnabled ? undefined : 'off'}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: `:root {\n  ${themeToCssVars(theme)}\n}` }} />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  )
}
