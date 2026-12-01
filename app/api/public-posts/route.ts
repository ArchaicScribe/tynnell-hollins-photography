import { NextResponse } from 'next/server'
import { getPublicPosts } from '@/app/lib/publicData'

// Public, read-only published-post list for the builder editor's LiveBlog block. Not
// Payload's own /api/posts, which requires sign-in.
export async function GET() {
  return NextResponse.json(await getPublicPosts())
}
