import { NextResponse } from 'next/server'
import { getBookingDateBounds } from '@/app/lib/publicData'

// Public, read-only booking-date bounds for the builder editor's form blocks. Only ever
// returns two date strings, never the BookingSettings document.
export async function GET() {
  return NextResponse.json(await getBookingDateBounds())
}
