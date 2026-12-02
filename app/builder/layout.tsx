import type { ReactNode } from 'react'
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
  archivo,
  robotoMono,
} from '@/app/fonts/fonts'
// Design tokens (incl. the shared --tape-* vars) so the Puck editor's taped
// Photo Gallery preview resolves them, matching the public render (TYN-230).
import '../(site)/styles/tokens.css'

// The site's font variables are defined here too, so the canvas can use the fonts chosen in Design.
// Root layout for the full-screen Puck editor (TYN-214 POC). Top-level routes
// each need their own root layout; the editor is intentionally chrome-free
// (no site nav/footer) so Puck owns the whole viewport.

export const metadata = { title: 'Page Builder' }

export default function BuilderLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${archivo.variable} ${robotoMono.variable} ${tangerine.variable} ${poppinsHeading.variable} ${poppinsBody.variable} ${abrilFatface.variable} ${cormorant.variable} ${barlow.variable} ${jost.variable} ${parisienne.variable} ${birthstone.variable}`}>
      <body className="puck-dark" style={{ margin: 0 }} suppressHydrationWarning>{children}</body>
    </html>
  )
}
