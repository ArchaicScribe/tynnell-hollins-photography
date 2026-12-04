import { describe, it, expect, vi, beforeEach } from 'vitest'
import { isValidElement, type ReactNode } from 'react'

// What a visitor can see while Tynnell is still working on something. Only the database and the
// sign-in are faked: each public address asks its own question and the stand-in answers it.

type Doc = Record<string, unknown>

const world = vi.hoisted(() => ({
  pages: [] as Record<string, unknown>[],
  posts: [] as Record<string, unknown>[],
  previewing: false,
}))

function matches(doc: Doc, where: Doc | undefined): boolean {
  return Object.entries(where ?? {}).every(([field, rule]) => {
    if (field === 'and') return (rule as Doc[]).every((part) => matches(doc, part))
    return Object.entries(rule as Doc).every(([test, value]) => {
      if (test === 'equals') return doc[field] === value
      if (test === 'not_equals') return doc[field] !== value
      if (test === 'less_than_equal') return String(doc[field]) <= String(value)
      if (test === 'in') return (value as unknown[]).includes(doc[field])
      if (test === 'not_in') return !(value as unknown[]).includes(doc[field])
      throw new Error(`the stand-in database does not know "${test}"`)
    })
  })
}

vi.mock('payload', () => ({
  getPayload: async () => ({
    find: async ({ collection, where }: { collection: string; where?: Doc }) => ({
      docs: (collection === 'pages' ? world.pages : collection === 'posts' ? world.posts : []).filter((doc) => matches(doc, where)),
    }),
    findGlobal: async () => ({}),
    auth: async () => ({ user: world.previewing ? { id: 1 } : null }),
  }),
}))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => ({
  draftMode: async () => ({ isEnabled: world.previewing }),
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  notFound: () => {
    throw new Error('not found')
  },
}))

const { default: home } = await import('@/app/(site)/page')
const { default: about } = await import('@/app/(site)/about/page')
const { default: blog } = await import('@/app/(site)/blog/page')
const { default: contact } = await import('@/app/(site)/contact/page')
const { default: portfolio } = await import('@/app/(site)/portfolio/page')
const { default: services } = await import('@/app/(site)/services/page')
const { default: testimonials } = await import('@/app/(site)/testimonials/page')
const { default: builderPage } = await import('@/app/(site)/[...slug]/page')
const { default: postPage, generateMetadata: postDetails } = await import('@/app/(site)/blog/[slug]/page')
const { default: sitemap } = await import('@/app/(site)/sitemap')
const { getBuilderNavLinks } = await import('@/app/lib/nav')
const { getPublicPosts } = await import('@/app/lib/publicData')

// The first element in a page's result that was given this prop.
function propOf<T>(node: ReactNode, name: string, wanted: (value: unknown) => boolean = () => true): T | undefined {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = propOf<T>(child, name, wanted)
      if (found !== undefined) return found
    }
    return undefined
  }
  if (!isValidElement<Record<string, unknown>>(node)) return undefined
  const value = node.props[name]
  if (value !== undefined && wanted(value)) return value as T
  return propOf<T>(node.props.children as ReactNode, name, wanted)
}

type Blocks = { content: { props: { text: string } }[] }
const ADDRESSES: [address: string, open: () => Promise<ReactNode>, placement: Doc][] = [
  ['/', () => home(), { isHomepage: true }],
  ['/about', () => about(), { promotedRoute: 'about' }],
  ['/blog', () => blog(), { promotedRoute: 'blog' }],
  ['/contact', () => contact(), { promotedRoute: 'contact' }],
  ['/portfolio', () => portfolio(), { promotedRoute: 'portfolio' }],
  ['/services', () => services(), { promotedRoute: 'services' }],
  ['/testimonials', () => testimonials(), { promotedRoute: 'testimonials' }],
  ['/portraits', () => builderPage({ params: Promise.resolve({ slug: ['portraits'] }) }), {}],
]

const words = (text: string) => ({ content: [{ type: 'Text', props: { id: 't', text } }], root: {} })

// The words from the page builder that this address shows, if any.
async function shownAt(open: () => Promise<ReactNode>): Promise<string[]> {
  try {
    const data = propOf<Blocks>(await open(), 'data', (value) => Array.isArray((value as Blocks).content))
    return data?.content.map((block) => block.props.text) ?? []
  } catch (err) {
    if ((err as Error).message === 'not found') return []
    throw err
  }
}

const onePage = (placement: Doc, more: Doc) => {
  world.pages = [{ id: 1, title: 'Page', slug: 'portraits', showInNav: true, updatedAt: '2026-01-01', content: words('live words'), draftContent: words('new words'), ...placement, ...more }]
}

beforeEach(() => {
  world.pages = []
  world.posts = []
  world.previewing = false
})

describe('a page that is not published yet', () => {
  it('shows nowhere to a visitor', async () => {
    for (const [address, open, placement] of ADDRESSES) {
      onePage(placement, { published: false })
      expect.soft(await shownAt(open), address).toEqual([])
    }
    expect(await getBuilderNavLinks()).toEqual([])
    expect((await sitemap()).map((entry) => entry.url).filter((url) => url.endsWith('/portraits'))).toEqual([])
  })
})

describe('a published page with a newer saved draft', () => {
  it('keeps showing visitors the published words', async () => {
    for (const [address, open, placement] of ADDRESSES) {
      onePage(placement, { published: true })
      expect.soft(await shownAt(open), address).toEqual(['live words'])
    }
  })

  it('shows her the draft in Preview, published or not', async () => {
    world.previewing = true
    for (const published of [true, false]) {
      for (const [address, open, placement] of ADDRESSES) {
        onePage(placement, { published })
        expect.soft(await shownAt(open), `${address}, published ${published}`).toEqual(['new words'])
      }
    }
  })
})

describe('draft and scheduled blog posts', () => {
  const post = (id: number, slug: string, title: string, status: string, publishedAt: string) =>
    ({ id, slug, title, excerpt: `${title} excerpt`, status, publishedAt, updatedAt: publishedAt })

  beforeEach(() => {
    world.posts = [
      post(1, 'spring', 'Spring minis', 'published', '2020-03-01T12:00:00.000Z'),
      post(2, 'surprise', 'Surprise announcement', 'draft', '2020-03-01T12:00:00.000Z'),
      post(3, 'next-year', 'Holiday booking', 'published', '2099-03-01T12:00:00.000Z'),
    ]
  })

  it('are left out of the blog, the live blog block and the sitemap', async () => {
    const listed = propOf<{ slug: string }[]>(await blog(), 'posts')
    const urls = (await sitemap()).map((entry) => entry.url).filter((url) => url.includes('/blog/'))

    expect(listed?.map((p) => p.slug)).toEqual(['spring'])
    expect((await getPublicPosts()).posts.map((p) => p.slug)).toEqual(['spring'])
    expect(urls).toEqual(['https://www.tynnellhollinsphotography.com/blog/spring'])
  })

  // The page answers "not found", but Next still sends the link preview details with that answer.
  it('cannot be opened, previewed in a link, or suggested under another post', async () => {
    for (const slug of ['surprise', 'next-year']) {
      const params = { params: Promise.resolve({ slug }) }
      await expect.soft(postPage(params), slug).rejects.toThrow('not found')
      const details = await postDetails(params, Promise.resolve({}) as never)
      expect.soft(JSON.stringify(details), slug).not.toMatch(/Surprise|Holiday/)
      expect.soft(details.robots, slug).toEqual({ index: false })
    }

    // Next's link and the block library refer to themselves, so those two keys are left out.
    const spring = JSON.stringify(await postPage({ params: Promise.resolve({ slug: 'spring' }) }), (key, value) => (key === 'config' || key === 'default' ? undefined : value))

    expect(spring).toContain('Spring minis')
    expect(spring).not.toMatch(/Surprise|Holiday/)
  })
})
