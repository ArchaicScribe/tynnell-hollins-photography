// @vitest-environment jsdom
// What a visitor sees on the built-in home, blog and testimonials pages when the studio is only
// partly filled in.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'

const state = vi.hoisted(() => ({
  docs: {} as Record<string, unknown[]>,
  globals: {} as Record<string, unknown>,
}))
vi.mock('payload', () => ({
  getPayload: async () => ({
    find: async ({ collection }: { collection: string }) => ({ docs: state.docs[collection] ?? [] }),
    findGlobal: async ({ slug }: { slug: string }) => state.globals[slug] ?? {},
  }),
}))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => ({
  draftMode: async () => ({ isEnabled: false }),
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}))

import Home from './page'
import BlogPage from './blog/page'
import BlogClient from './blog/BlogClient'
import TestimonialsPage from './testimonials/page'
import { generateMetadata as postMetadata } from './blog/[slug]/page'
import Hero from '@/app/components/Hero/Hero'
import JsonLd from '@/app/components/JsonLd/JsonLd'
import PortfolioTeaser from '@/app/components/PortfolioTeaser/PortfolioTeaser'
import AboutPreview from '@/app/components/AboutPreview/AboutPreview'

type Node = { type?: unknown; props?: Record<string, unknown> }

/** Every element in an unrendered server page that has the given type. */
function elements(tree: ReactNode, type: unknown): Node[] {
  if (Array.isArray(tree)) return tree.flatMap((child) => elements(child, type))
  const node = tree as Node | null
  if (!node?.props) return []
  const own = node.type === type ? [node] : []
  return [...own, ...elements(node.props.children as ReactNode, type)]
}

beforeEach(() => {
  state.docs = {}
  state.globals = {}
})
afterEach(() => {
  cleanup()
  vi.unstubAllEnvs()
})

describe('the home page favorites', () => {
  const photo = { id: '1', title: 'IMG client notes', imageUrl: '/a.jpg', category: 'weddings' }

  it('captions a photo with its public caption, never its private name', () => {
    render(<PortfolioTeaser photos={[{ ...photo, caption: 'First dance' }]} />)

    expect(screen.getByText('First dance')).toBeTruthy()
    expect(screen.queryByText('IMG client notes')).toBeNull()
  })

  it('is given the public caption by the home page', async () => {
    state.docs.photos = [{ id: 1, caption: 'First dance', url: '/a.jpg' }]

    const [teaser] = elements(await Home(), PortfolioTeaser)

    expect((teaser.props?.photos as { caption?: string }[])[0].caption).toBe('First dance')
  })

  it('shows only the photos there are, each linking to its own page', () => {
    render(<PortfolioTeaser photos={[photo]} />)

    const links = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(links).toEqual(['/wedding-photography', '/portfolio'])
  })

  it('is left out entirely when nothing is featured', () => {
    const { container } = render(<PortfolioTeaser photos={[]} />)

    expect(container.innerHTML).toBe('')
  })
})

describe('the home page without a headshot', () => {
  it('shows no empty picture box', () => {
    render(<AboutPreview about={null} />)

    expect(screen.queryByText('Photographer portrait')).toBeNull()
  })
})

describe('the home banner', () => {
  it('falls back to the standing picture when no slide has one', async () => {
    state.globals['hero-slides'] = { slides: [{ image: 99, caption: '' }] }

    const [hero] = elements(await Home(), Hero)

    const slides = hero.props?.slides as { imageUrl: string; tagline?: string }[]
    expect(slides.map((s) => s.imageUrl)).toEqual(['/hero-background.jpg'])
  })

  it('keeps the standing tagline when a caption is left empty', async () => {
    state.globals['hero-slides'] = { slides: [{ image: { url: '/slide.jpg' }, caption: ' ' }] }

    const [hero] = elements(await Home(), Hero)

    expect((hero.props?.slides as { tagline?: string }[])[0].tagline).toBeUndefined()
  })
})

describe('testimonials in search results', () => {
  it('claims no star rating nobody gave', async () => {
    state.docs.testimonials = [{ id: 1, clientName: 'A client', quote: 'Lovely.' }]

    const [jsonLd] = elements(await TestimonialsPage(), JsonLd)

    expect(JSON.stringify(jsonLd.props?.data)).toContain('Lovely.')
    expect(JSON.stringify(jsonLd.props?.data)).not.toMatch(/rating/i)
  })
})

describe('the journal', () => {
  it('has a main heading', async () => {
    const headings = elements(await BlogPage(), 'h1')

    expect(headings).toHaveLength(1)
    expect(headings[0].props?.children).toBe('Blog')
  })

  it("dates a post by the studio's day, not the server's", () => {
    vi.stubEnv('TZ', 'UTC')
    // 7 pm on June 1 in Albuquerque.
    const post = { id: 1, title: 'Evening', slug: 'evening', publishedAt: '2026-06-02T01:00:00.000Z', category: null, excerpt: null, coverImage: null }

    render(<BlogClient posts={[post]} categories={[]} />)

    expect(screen.getByText('June 1, 2026')).toBeTruthy()
  })

  it('shares a post without a cover with the site picture and name', async () => {
    state.docs.posts = [{ id: 1, title: 'Words only', slug: 'words' }]
    const parent = Promise.resolve({
      openGraph: { images: [{ url: '/opengraph-image' }], siteName: 'Studio', locale: 'en_US' },
    })

    const meta = await postMetadata({ params: Promise.resolve({ slug: 'words' }) }, parent as never)

    expect(meta.openGraph).toMatchObject({
      images: [{ url: '/opengraph-image' }],
      siteName: 'Studio',
      locale: 'en_US',
    })
  })
})
