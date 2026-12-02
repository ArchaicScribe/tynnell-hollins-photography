import { describe, it, expect, vi } from 'vitest'

const page = { slug: '/evil.example' }
vi.mock('payload', () => ({
  getPayload: async () => ({ auth: async () => ({ user: { id: 1 } }), find: async () => ({ docs: [page] }) }),
}))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => ({ headers: async () => new Headers(), draftMode: async () => ({ enable: () => {} }) }))

const { GET } = await import('./route')

describe('GET /api/builder-preview', () => {
  // A stored address starting with a slash would otherwise read as another website.
  it.each(['/evil.example', '\\evil.example', '//evil.example'])('stays on this site for the stored address %j', async (slug) => {
    page.slug = slug

    const res = await GET(new Request(`https://www.tynnellhollinsphotography.com/api/builder-preview?slug=x`))

    expect(new URL(res.headers.get('location')!).host).toBe('www.tynnellhollinsphotography.com')
  })
})
