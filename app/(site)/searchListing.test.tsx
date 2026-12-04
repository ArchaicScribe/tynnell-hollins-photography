import { describe, it, expect, vi, beforeEach } from 'vitest'

const state = vi.hoisted(() => ({ page: null as Record<string, unknown> | null }))
vi.mock('payload', () => ({
  getPayload: vi.fn().mockResolvedValue({
    find: async () => ({ docs: state.page ? [state.page] : [] }),
    findGlobal: async () => ({}),
  }),
}))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => ({
  draftMode: async () => ({ isEnabled: false }),
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}))
vi.mock('next/navigation', async (original) => ({
  ...(await original<typeof import('next/navigation')>()),
  permanentRedirect: (to: string) => {
    throw new Error(`redirect:${to}`)
  },
}))

import BuilderPublicPage, { generateMetadata as builderMetadata } from './[...slug]/page'
import { generateMetadata as about } from './about/page'
import { generateMetadata as blog } from './blog/page'
import { generateMetadata as contact } from './contact/page'
import { generateMetadata as portfolio } from './portfolio/page'
import { generateMetadata as services } from './services/page'
import { generateMetadata as testimonials } from './testimonials/page'

const params = (slug: string) => ({ params: Promise.resolve({ slug: [slug] }) })
const builderPage = (slug: string, extra: Record<string, unknown> = {}) => {
  state.page = { title: slug, slug, content: { content: [], root: {} }, ...extra }
}

beforeEach(() => {
  state.page = null
})

// A promoted builder page returned only a title, so those pages fell back to the home page's
// description in search results.
describe('page descriptions', () => {
  const routes = { about, blog, contact, portfolio, services, testimonials }

  it('gives each main page a description of its own', async () => {
    const seen: string[] = []
    for (const [name, metadata] of Object.entries(routes)) {
      builderPage(name, { promotedRoute: name })
      seen.push(String((await metadata()).description ?? ''))
    }
    for (const slug of ['wedding-photography', 'portraits']) {
      builderPage(slug)
      seen.push(String((await builderMetadata(params(slug))).description ?? ''))
    }

    expect(seen).not.toContain('')
    expect(new Set(seen).size).toBe(seen.length)
  })

  it('leaves a page she adds herself on the site description', async () => {
    builderPage('minis')

    // The key must be absent: Next reads "description: undefined" as "no description" and
    // drops the site's own.
    expect(await builderMetadata(params('minis'))).not.toHaveProperty('description')
  })
})

describe('builder addresses of pages that live elsewhere', () => {
  it('send visitors to the real address, and leave ordinary pages where they are', async () => {
    builderPage('home-builder', { isHomepage: true })
    await expect(BuilderPublicPage(params('home-builder'))).rejects.toThrow(/^redirect:\/$/)

    builderPage('portfolio-builder', { promotedRoute: 'portfolio' })
    await expect(BuilderPublicPage(params('portfolio-builder'))).rejects.toThrow('redirect:/portfolio')

    builderPage('portraits')
    await expect(BuilderPublicPage(params('portraits'))).resolves.toBeTruthy()
  })
})
