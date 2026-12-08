import { NextResponse } from 'next/server'
import { requireBuilderUser } from '@/app/lib/builderAuth'
import { slugify } from '@/app/lib/slug'
import type { Post } from '@/payload-types'
import { isPageData } from '@/app/builder/isPageData'

// Persist edits from the in-context blog editor (/blog-editor/[slug]).
// Autosave never changes what visitors see: a draft post takes the changes
// directly, and a published post keeps them in `draftEdits` until
// `publish: true` (Publish or Update) puts them on the post. `unpublish: true`
// (Take Off Site) makes it a draft again. The reply says `waiting: true` while
// there are changes not on the site yet.
// Posts.ts's own afterChange hook (revalidatePost) handles revalidation, so
// no manual revalidatePath call is needed here.
export const dynamic = 'force-dynamic'

const ALLOWED_FIELDS = ['title', 'slug', 'excerpt', 'publishedAt', 'coverImage', 'category', 'body'] as const

type Patch = Partial<Pick<Post, (typeof ALLOWED_FIELDS)[number]>>

export async function POST(request: Request) {
  const auth = await requireBuilderUser()
  if (auth instanceof NextResponse) return auth
  const { payload } = auth

  let id: number
  let patch: Patch
  let publish = false
  let takeDown = false
  try {
    const body = await request.json()
    id = Number(body?.id)
    patch = {}
    if (body?.patch && typeof body.patch === 'object') {
      for (const key of ALLOWED_FIELDS) {
        if (key in body.patch) (patch as Record<string, unknown>)[key] = body.patch[key]
      }
    }
    publish = body?.publish === true
    takeDown = body?.unpublish === true && !publish
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  if (!id || Number.isNaN(id)) {
    return NextResponse.json({ error: 'Missing post id' }, { status: 400 })
  }
  if (Object.keys(patch).length === 0 && !publish && !takeDown) {
    return NextResponse.json({ error: 'Nothing to save' }, { status: 400 })
  }
  if ('body' in patch && patch.body !== null && !isPageData(patch.body)) {
    return NextResponse.json({ error: 'This post content is damaged, so it was not saved.' }, { status: 400 })
  }
  if ('slug' in patch) {
    const slug = slugify(String(patch.slug ?? ''))
    if (!slug) {
      return NextResponse.json({ error: 'A post needs a web address. Type at least one letter or number.' }, { status: 400 })
    }
    patch.slug = slug
  }

  try {
    const post = await payload.findByID({ collection: 'posts', id, depth: 0 })
    const waiting = (post.draftEdits ?? null) as Patch | null

    if (post.status === 'published' && !publish && !takeDown) {
      // Checked now: an address that is already taken would make every Update fail.
      if (patch.slug && patch.slug !== post.slug) {
        const { docs } = await payload.find({
          collection: 'posts',
          where: { and: [{ slug: { equals: patch.slug } }, { id: { not_equals: id } }] },
          limit: 1,
          depth: 0,
        })
        if (docs.length > 0) {
          return NextResponse.json({ error: 'Another post already uses that web address.' }, { status: 400 })
        }
      }
      const draftEdits = { ...waiting, ...patch }
      await payload.update({ collection: 'posts', id, data: { draftEdits } })
      return NextResponse.json({ ok: true, slug: draftEdits.slug ?? post.slug, waiting: true })
    }

    const updated = await payload.update({
      collection: 'posts',
      id,
      data: publish || takeDown
        ? { ...waiting, ...patch, status: publish ? 'published' : 'draft', ...(waiting ? { draftEdits: null } : {}) }
        : patch,
    })
    return NextResponse.json({ ok: true, slug: updated.slug, waiting: false })
  } catch (err) {
    console.error('[blog-editor/save] failed to save post:', err)
    return NextResponse.json({ error: 'Failed to save post' }, { status: 500 })
  }
}
