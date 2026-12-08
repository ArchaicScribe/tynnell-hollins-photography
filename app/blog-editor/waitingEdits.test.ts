import { describe, it, expect } from 'vitest'
import type { Payload } from 'payload'
import type { Post } from '@/payload-types'
import { showWaitingEdits } from './waitingEdits'

const payload = { findByID: async ({ id }: { id: number }) => ({ id, url: `/photo-${id}.jpg` }) } as unknown as Payload

// The editor saves what it shows, so showing the live words would overwrite the waiting ones.
describe('reopening a published post with changes waiting', () => {
  it('shows what she last typed and picked, at the address the post still has', async () => {
    const post = {
      id: 1, slug: 'a-post', title: 'Live title', excerpt: 'Live summary', coverImage: { id: 3 },
      draftEdits: { title: 'New title', slug: 'new-address', coverImage: 5 },
    } as unknown as Post

    expect(await showWaitingEdits(payload, post)).toMatchObject({
      title: 'New title', excerpt: 'Live summary', slug: 'a-post', coverImage: { id: 5, url: '/photo-5.jpg' },
    })
  })
})