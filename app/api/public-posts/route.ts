import { NextResponse } from 'next/server'
import { getPublicPosts } from '@/app/lib/publicData'
import { requireBuilderUser } from '@/app/lib/builderAuth'

// Signed-in only. Read-only published-post list for the builder editor's LiveBlog block. Not
// Payload's own /api/posts, which requires sign-in.
export async function GET() {
  const auth = await requireBuilderUser()
  if (auth instanceof NextResponse) return auth
  return NextResponse.json(await getPublicPosts())
}
