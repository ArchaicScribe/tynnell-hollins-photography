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
import BlogClient from './blog/BlogClient'
import TestimonialsPage from './testimonials/page'
import { generateMetadata as postMetadata } from './blog/[slug]/page'
import Hero from '@/app/components/Hero/Hero'
import JsonLd from '@/app/components/JsonLd/JsonLd'
import PortfolioTeaser from '@/app/components/PortfolioTeaser/PortfolioTeaser'
import AboutPreview from '@/app/components/AboutPreview/AboutPreview'
import Testimonials from '@/app/components/Testimonials/Testimonials'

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
  // A photo's name is for the studio, and may be a note about the client.
  it('captions a photo with its public caption, never its private name', async () => {
    state.docs.photos = [{ id: 1, title: 'IMG client notes', caption: 'First dance', url: '/a.jpg' }]
    const [teaser] = elements(await Home(), PortfolioTeaser)

    render(<PortfolioTeaser {...(teaser.props as unknown as Parameters<typeof PortfolioTeaser>[0])} />)

    expect(screen.getByText('First dance')).toBeTruthy()
    expect(screen.queryByText('IMG client notes')).toBeNull()
  })

  it('is left out entirely when nothing is featured', () => {
    const { container } = render(<PortfolioTeaser photos={[]} />)

    expect(container.innerHTML).toBe('')
  })
})

describe('the home page reviews', () => {
  it('are left out until she has a review of her own, never filled in with stand-ins', () => {
    const { container } = render(<Testimonials testimonials={[]} />)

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
  it('falls back to the standing picture and tagline when a slide is only half filled in', async () => {
    state.globals['hero-slides'] = { slides: [{ image: 99, caption: '' }] }
    const [unpictured] = elements(await Home(), Hero)
    state.globals['hero-slides'] = { slides: [{ image: { url: '/slide.jpg' }, caption: ' ' }] }
    const [uncaptioned] = elements(await Home(), Hero)

    expect((unpictured.props?.slides as { imageUrl: string }[]).map((s) => s.imageUrl)).toEqual(['/hero-background.jpg'])
    expect((uncaptioned.props?.slides as { tagline?: string }[])[0].tagline).toBeUndefined()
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
