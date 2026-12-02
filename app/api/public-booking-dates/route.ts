import { NextResponse } from 'next/server'
import { getBookingDateBounds } from '@/app/lib/publicData'
import { requireBuilderUser } from '@/app/lib/builderAuth'

// Signed-in only. Read-only booking-date bounds for the builder editor's form blocks. Only ever
// returns two date strings, never the BookingSettings document.
export async function GET() {
  const auth = await requireBuilderUser()
  if (auth instanceof NextResponse) return auth
  return NextResponse.json(await getBookingDateBounds())
}
