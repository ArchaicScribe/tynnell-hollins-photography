import { describe, it, expect, vi, beforeEach } from 'vitest'

const findMock = vi.fn()

vi.mock('payload', () => ({
  getPayload: vi.fn().mockResolvedValue({ find: findMock }),
}))

vi.mock('@payload-config', () => ({ default: {} }))

const { default: sitemap } = await import('./sitemap')

const PAST = '2020-01-01T00:00:00.000Z'
const UPDATED = '2026-10-01T00:00:00.000Z'

function gallery(slug: string, overrides: Record<string, unknown> = {}) {
  return {
    slug,
    status: 'published',
    isPasswordProtected: false,
    expiresAt: null,
    seoIndexable: true,
    updatedAt: UPDATED,
    ...overrides,
  }
}

beforeEach(() => {
  findMock.mockReset()
})

describe('sitemap', () => {
  it('omits protected, expired, and non-indexable galleries', async () => {
    findMock.mockImplementation(async ({ collection }: { collection: string }) => {
      if (collection === 'galleries') {
        return {
          docs: [
            gallery('public-wedding'),
            gallery('legacy-no-flag', { seoIndexable: undefined }),
            gallery('private-client', { isPasswordProtected: true }),
            gallery('old-client', { expiresAt: PAST }),
            gallery('hidden-from-search', { seoIndexable: false }),
          ],
        }
      }
      return { docs: [] }
    })

    const urls = (await sitemap()).map(entry => entry.url)
    const galleryUrls = urls.filter(u => u.includes('/portfolio/'))

    expect(galleryUrls).toEqual([
      'https://www.tynnellhollinsphotography.com/portfolio/public-wedding',
      'https://www.tynnellhollinsphotography.com/portfolio/legacy-no-flag',
    ])
  })
})

// The home page and "My work" are builder pages that render at "/" and "/portfolio". Listing
// them under their own page addresses as well put duplicates in search results.
describe('sitemap builder pages', () => {
  const pages = [
    { slug: 'home-builder', isHomepage: true, updatedAt: UPDATED },
    { slug: 'portfolio-builder', promotedRoute: 'portfolio', updatedAt: UPDATED },
    { slug: 'about', promotedRoute: 'about', updatedAt: UPDATED },
    { slug: 'portraits', updatedAt: UPDATED },
  ]
  const urls = async () => {
    findMock.mockImplementation(async ({ collection }: { collection: string }) => ({ docs: collection === 'pages' ? pages : [] }))
    return (await sitemap()).map(entry => entry.url)
  }

  it('lists every address once', async () => {
    const list = await urls()
    expect(list).toHaveLength(new Set(list).size)
  })

  it('never lists the home or promoted pages under their builder addresses', async () => {
    const list = await urls()
    expect(list.filter(u => /home-builder|portfolio-builder/.test(u))).toEqual([])
    expect(list).toContain('https://www.tynnellhollinsphotography.com/portraits')
  })

  it('uses the www address the site answers on', async () => {
    expect((await urls()).every(u => u.startsWith('https://www.tynnellhollinsphotography.com'))).toBe(true)
  })
})
