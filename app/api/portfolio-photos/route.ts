import { NextRequest, NextResponse } from 'next/server'
import { getPortfolioPhotos } from '@/app/lib/publicData'

// Public, read-only photo list for the builder editor's PortfolioGrid block. Not Payload's
// own /api/photos, which requires sign-in and would return every field of every photo.
export async function GET(req: NextRequest) {
  return NextResponse.json({ photos: await getPortfolioPhotos(req.nextUrl.searchParams.get('category')) })
}
