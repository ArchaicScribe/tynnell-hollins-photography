import { describe, it, expect } from 'vitest'
import { homeAndAboutLinks } from './homeAndAboutLinks'

// The old "Hero Slides" and "About Page" settings are only read while the built-in pages show.
// Once she has replaced those pages in the website editor, anything typed there never appears.

const hrefs = (pages: Parameters<typeof homeAndAboutLinks>[0]) => homeAndAboutLinks(pages).map((link) => link.href)

describe('the studio links for the home and about pages', () => {
  it('open the website editor for pages that were built there', () => {
    expect(hrefs([
      { slug: 'home-builder', published: true, isHomepage: true },
      { slug: 'about', published: true, promotedRoute: 'about' },
    ])).toEqual(['/builder/home-builder', '/builder/about'])
  })

  it('open the old settings while the built-in pages are still the ones showing', () => {
    expect(hrefs([
      { slug: 'home-builder', published: false, isHomepage: true },
      { slug: 'about', published: false, promotedRoute: 'about' },
    ])).toEqual(['/admin/globals/hero-slides', '/admin/globals/about-page'])
  })
})
