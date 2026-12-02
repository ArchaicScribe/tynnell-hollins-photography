import { NextRequest, NextResponse } from 'next/server'
import { getPortfolioPhotos } from '@/app/lib/publicData'
import { requireBuilderUser } from '@/app/lib/builderAuth'

// Signed-in only. Read-only photo list for the builder editor's PortfolioGrid block. Not Payload's
// own /api/photos, which requires sign-in and would return every field of every photo.
export async function GET(req: NextRequest) {
  const auth = await requireBuilderUser()
  if (auth instanceof NextResponse) return auth
  return NextResponse.json({ photos: await getPortfolioPhotos(req.nextUrl.searchParams.get('category')) })
}
