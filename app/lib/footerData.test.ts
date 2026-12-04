import { describe, it, expect, vi, beforeEach } from 'vitest'

const findMock = vi.fn()
const builderLinksMock = vi.fn()

vi.mock('payload', () => ({
  getPayload: vi.fn().mockResolvedValue({ find: (...args: unknown[]) => findMock(...args) }),
}))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('@/app/lib/nav', () => ({ getBuilderNavLinks: () => builderLinksMock() }))

const { getFooterData, TERMS_SLUG, PRIVACY_SLUG } = await import('./footerData')

type Args = { collection: string; where?: { and?: { slug?: { equals: string } }[] }; limit?: number; sort?: string }

// What the database holds. Like the real one, a draft page only matches a query that allows drafts.
function givenDatabase({ photos = [], pages = [] }: { photos?: object[]; pages?: { slug: string; published: boolean }[] }) {
  findMock.mockImplementation(async (args: Args) => {
    if (args.collection === 'photos') return { docs: photos }
    const slug = args.where?.and?.find((c) => c.slug)?.slug?.equals
    const publishedOnly = JSON.stringify(args.where).includes('"published":{"equals":true}')
    return { docs: pages.filter((p) => p.slug === slug && (p.published || !publishedOnly)) }
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  builderLinksMock.mockResolvedValue([])
})

describe('the footer', () => {
  it('shows photos in their web size, skipping one with no file', async () => {
    givenDatabase({
      photos: [
        { id: 1, url: 'https://media.example/1.jpg', sizes: { card: { url: 'https://media.example/1-card.jpg' } } },
        { id: 2, url: null },
        { id: 3, url: 'https://media.example/3.jpg' },
      ],
    })

    expect((await getFooterData()).stripPhotos).toEqual([
      { id: 1, src: 'https://media.example/1-card.jpg' },
      { id: 3, src: 'https://media.example/3.jpg' },
    ])
  })

  it('links to terms and privacy only once that page is published', async () => {
    givenDatabase({ pages: [{ slug: TERMS_SLUG, published: true }, { slug: PRIVACY_SLUG, published: false }] })

    const data = await getFooterData()

    expect(data.hasTerms).toBe(true)
    expect(data.hasPrivacy).toBe(false)
  })

  it('does not list a page twice', async () => {
    givenDatabase({})
    builderLinksMock.mockResolvedValue(
      [`/${TERMS_SLUG}`, `/${PRIVACY_SLUG}`, '/services', '/wedding-photography', '/pricing'].map((href) => ({ label: href, href })),
    )

    expect((await getFooterData()).builderLinks.map((l) => l.href)).toEqual(['/pricing'])
  })

  // The footer is on every page: a failed read must not take the pages down with it.
  it('comes up empty, not broken, when the database cannot be read', async () => {
    findMock.mockRejectedValue(new Error('database down'))

    await expect(getFooterData()).resolves.toMatchObject({ stripPhotos: [], hasTerms: false, hasPrivacy: false })
  })
})
