// Where the studio sends her to change the home and About pages. The "Hero Slides" and "About
// Page" settings only feed the built-in pages; once a published website editor page has taken
// over, typing there changes nothing, so the link opens that page instead.

type PageRow = { slug?: string | null; published?: boolean | null; isHomepage?: boolean | null; promotedRoute?: string | null }

export type StudioLink = { label: string; href: string }

export function homeAndAboutLinks(pages: PageRow[]): StudioLink[] {
  const live = pages.filter((page) => page.published && page.slug)
  const home = live.find((page) => page.isHomepage)
  const about = live.find((page) => page.promotedRoute === 'about')
  return [
    home ? { label: 'Home Page', href: `/builder/${home.slug}` } : { label: 'Hero Slides', href: '/admin/globals/hero-slides' },
    { label: 'About Page', href: about ? `/builder/${about.slug}` : '/admin/globals/about-page' },
  ]
}
