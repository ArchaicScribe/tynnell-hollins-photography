import { describe, it, expect } from 'vitest'
import { legacyRedirects } from './redirects.mjs'

// Wedding and Portraits became their own pages (/wedding-photography and
// /portraits). The old gallery category addresses must keep working for old
// links and search results, but must not swallow real album addresses.
describe('legacyRedirects', () => {
  it('forwards old and mistyped addresses without swallowing album addresses', () => {
    for (const [source, destination] of [
      ['/portfolio/weddings', '/wedding-photography'],
      ['/portfolio/portraits', '/portraits'],
      ['/portfolio/family', '/portraits'],
      ['/comingsoon', '/coming-soon'],
    ]) {
      expect.soft(legacyRedirects, source).toContainEqual({ source, destination, permanent: true })
    }
    // Exact addresses only: a pattern could take over /portfolio/<album>.
    for (const r of legacyRedirects) expect.soft(r.source).not.toMatch(/[:*()?]/)
  })
})
