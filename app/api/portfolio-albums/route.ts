import { NextRequest, NextResponse } from 'next/server'
import { getPublicAlbums } from '@/app/lib/publicData'

// Public, read-only album cards for the builder editor's AlbumGrid block. Payload's own
// /api/galleries has no public read access (a direct request returns 403).
export async function GET(req: NextRequest) {
  return NextResponse.json({ albums: await getPublicAlbums(req.nextUrl.searchParams.get('category')) })
}
