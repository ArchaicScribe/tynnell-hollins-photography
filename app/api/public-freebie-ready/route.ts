import { NextResponse } from 'next/server'
import { isFreebieReady } from '@/app/lib/publicData'

// Public, read-only readiness check for the builder editor's Email Signup block. Returns
// ONLY a boolean: the guide link never leaves the server. Any failure answers "not ready".
export async function GET() {
  try {
    return NextResponse.json({ ready: await isFreebieReady() })
  } catch (e) {
    console.error('[public-freebie-ready] could not read the freebie settings:', e)
    return NextResponse.json({ ready: false })
  }
}
