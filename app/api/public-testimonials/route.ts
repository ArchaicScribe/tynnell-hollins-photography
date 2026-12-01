import { NextResponse } from 'next/server'
import { getPublicTestimonials } from '@/app/lib/publicData'
import { requireBuilderUser } from '@/app/lib/builderAuth'

// Signed-in only. Read-only testimonial list for the builder editor's LiveTestimonials block. Not
// Payload's own /api/testimonials, which requires sign-in.
export async function GET() {
  const auth = await requireBuilderUser()
  if (auth instanceof NextResponse) return auth
  return NextResponse.json({ testimonials: await getPublicTestimonials() })
}
