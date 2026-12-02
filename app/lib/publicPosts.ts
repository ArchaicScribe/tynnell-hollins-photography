import type { Where } from 'payload'

// What the public may see: published, and the publish date has arrived (a future date
// schedules a post). Every public read of posts goes through this.
export function publicPostsWhere(...extra: Where[]): Where {
  return {
    and: [
      { status: { equals: 'published' } },
      { publishedAt: { less_than_equal: new Date().toISOString() } },
      ...extra,
    ],
  }
}
