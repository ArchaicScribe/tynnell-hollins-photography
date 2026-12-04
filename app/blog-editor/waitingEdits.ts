import type { Payload } from 'payload'
import type { Post } from '@/payload-types'

/** Changes to a published post that Update has not put on the site yet. */
export type WaitingEdits = Partial<
  Pick<Post, 'title' | 'slug' | 'excerpt' | 'publishedAt' | 'coverImage' | 'category' | 'body'>
>

export function waitingEdits(post: Post): WaitingEdits | null {
  return (post.draftEdits ?? null) as WaitingEdits | null
}

/**
 * The post as she last left it, for the editor: the waiting changes laid over
 * the post. The slug stays the one on the site, since that is the editor's address.
 */
export async function showWaitingEdits(payload: Payload, post: Post): Promise<Post> {
  const edits = waitingEdits(post)
  if (!edits) return post
  const shown: Post = { ...post, ...edits, slug: post.slug }
  if (typeof edits.coverImage === 'number') {
    // The editor draws the cover from the photo itself, not its number.
    shown.coverImage = await payload.findByID({ collection: 'photos', id: edits.coverImage, depth: 0 }).catch(() => null)
  }
  return shown
}