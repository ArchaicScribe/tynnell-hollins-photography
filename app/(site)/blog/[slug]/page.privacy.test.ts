// What an anonymous visitor can learn about a post that is not public yet.
import { describe, it, expect, vi } from 'vitest'

const draft = { slug: 'surprise', title: 'Surprise announcement', excerpt: 'Not yet', status: 'draft' }

// A stand-in database that holds one draft and honours the status condition.
vi.mock('payload', () => ({
  getPayload: async () => ({
    find: async ({ where }: { where: unknown }) => ({
      docs: JSON.stringify(where).includes('"status":{"equals":"published"}') ? [] : [draft],
    }),
  }),
}))
vi.mock('@payload-config', () => ({ default: {} }))

const { generateMetadata } = await import('./page')

describe('link preview details of a draft post', () => {
  // The page answers "not found", but Next still sends these details with that answer.
  it('says nothing about it', async () => {
    const meta = await generateMetadata({ params: Promise.resolve({ slug: 'surprise' }) }, Promise.resolve({}) as never)

    expect(JSON.stringify(meta)).not.toMatch(/Surprise announcement|Not yet/)
    expect(meta.robots).toEqual({ index: false })
  })
})
