import { NextRequest, NextResponse } from 'next/server'
import { getPublicAlbums } from '@/app/lib/publicData'
import { requireBuilderUser } from '@/app/lib/builderAuth'

// Signed-in only. Read-only album cards for the builder editor's AlbumGrid block. Payload's own
// /api/galleries has no public read access (a direct request returns 403).
export async function GET(req: NextRequest) {
  const auth = await requireBuilderUser()
  if (auth instanceof NextResponse) return auth
  return NextResponse.json({ albums: await getPublicAlbums(req.nextUrl.searchParams.get('category')) })
}
