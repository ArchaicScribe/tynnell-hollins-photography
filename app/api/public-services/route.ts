import { NextResponse } from 'next/server'
import { getPublicServices } from '@/app/lib/publicData'
import { requireBuilderUser } from '@/app/lib/builderAuth'

// Signed-in only. Read-only service list for the builder editor's LiveServices block. Not Payload's
// own /api/services, which requires sign-in. Public pages read the same list directly.
export async function GET() {
  const auth = await requireBuilderUser()
  if (auth instanceof NextResponse) return auth
  return NextResponse.json({ services: await getPublicServices() })
}
