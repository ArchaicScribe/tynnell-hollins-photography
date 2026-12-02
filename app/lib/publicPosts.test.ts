import { describe, it, expect, vi, afterEach } from 'vitest'
import { publicPostsWhere } from './publicPosts'

// A post is public once it is published AND its publish date has arrived. The editor promises
// that a future date schedules the post.
describe('publicPostsWhere', () => {
  afterEach(() => { vi.useRealTimers() })

  it('asks only for published posts dated now or earlier', () => {
    vi.useFakeTimers({ now: new Date('2026-12-02T18:00:00Z') })

    expect(publicPostsWhere()).toEqual({
      and: [{ status: { equals: 'published' } }, { publishedAt: { less_than_equal: '2026-12-02T18:00:00.000Z' } }],
    })
  })

  it('keeps any extra condition', () => {
    expect(publicPostsWhere({ slug: { equals: 'spring' } }).and).toContainEqual({ slug: { equals: 'spring' } })
  })
})
