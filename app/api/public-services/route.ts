import { NextResponse } from 'next/server'
import { getPublicServices } from '@/app/lib/publicData'

// Public, read-only service list for the builder editor's LiveServices block. Not Payload's
// own /api/services, which requires sign-in. Public pages read the same list directly.
export async function GET() {
  return NextResponse.json({ services: await getPublicServices() })
}
