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

describe('sitemap pages with nothing on them', () => {
  it('are not offered to search engines', async () => {
    findMock.mockImplementation(async ({ collection }: { collection: string }) => ({
      docs:
        collection === 'testimonials'
          ? [{ id: 1 }]
          : collection === 'pages'
            ? ['services', 'testimonials', 'blog'].map((route) => ({ slug: route, promotedRoute: route, updatedAt: UPDATED }))
            : [],
    }))

    const paths = (await sitemap()).map(entry => entry.url.replace('https://www.tynnellhollinsphotography.com', ''))

    expect(paths).toContain('/testimonials')
    expect(paths).not.toContain('/services')
    expect(paths).not.toContain('/blog')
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

  it('lists each once, under the www address visitors see', async () => {
    const list = await urls()
    const www = 'https://www.tynnellhollinsphotography.com'

    expect(list).toHaveLength(new Set(list).size)
    expect(list.filter(u => /home-builder|portfolio-builder/.test(u))).toEqual([])
    expect(list).toContain(`${www}/portraits`)
    expect(list.every(u => u.startsWith(www))).toBe(true)
  })
})
