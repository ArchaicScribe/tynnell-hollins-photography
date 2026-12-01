import { NextResponse } from 'next/server'
import { getPublicTestimonials } from '@/app/lib/publicData'

// Public, read-only testimonial list for the builder editor's LiveTestimonials block. Not
// Payload's own /api/testimonials, which requires sign-in.
export async function GET() {
  return NextResponse.json({ testimonials: await getPublicTestimonials() })
}
