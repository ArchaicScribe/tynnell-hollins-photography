import { createHash } from 'crypto'
import { jwtVerify } from 'jose'
import { NextRequest, NextResponse } from 'next/server'

// Whether the cookie is a sign-in this site issued and that has not run out. Payload signs
// with the first 32 characters of the SHA-256 of PAYLOAD_SECRET.
async function isSignedIn(token: string | undefined): Promise<boolean> {
  const secret = process.env.PAYLOAD_SECRET
  if (!token || !secret) return false
  const key = new TextEncoder().encode(createHash('sha256').update(secret).digest('hex').slice(0, 32))
  try {
    await jwtVerify(token, key, { algorithms: ['HS256'] })
    return true
  } catch {
    return false
  }
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Redirect bare /admin to the standalone studio dashboard
  if (pathname === '/admin' || pathname === '/admin/') {
    return NextResponse.redirect(new URL('/studio', request.url))
  }

  if (process.env.COMING_SOON !== 'true') return NextResponse.next()
  if (pathname.startsWith('/coming-soon')) return NextResponse.next()
  // Signed-in people bypass Coming Soon everywhere, so they can check the real
  // site and the admin Live Preview pane (TYN-200) shows the actual public
  // page instead of the coming-soon screen. Everyone else sees coming-soon.
  // Every studio page and route still checks the sign-in itself.
  if (await isSignedIn(request.cookies.get('payload-token')?.value)) return NextResponse.next()
  if (pathname.startsWith('/admin')) return NextResponse.next()
  if (pathname.startsWith('/studio')) return NextResponse.next()
  if (pathname.startsWith('/gallery-editor')) return NextResponse.next()
  if (pathname.startsWith('/photo-library')) return NextResponse.next()
  if (pathname.startsWith('/availability')) return NextResponse.next()
  // The page builder is admin-only and auth-gated, so let it through during
  // Coming Soon mode (same as /admin) instead of rewriting it to /coming-soon.
  if (pathname.startsWith('/builder')) return NextResponse.next()
  if (pathname.startsWith('/blog-editor')) return NextResponse.next()
  if (pathname.startsWith('/api')) return NextResponse.next()
  if (pathname.startsWith('/book')) return NextResponse.next()
  if (pathname.startsWith('/_next')) return NextResponse.next()
  if (pathname.startsWith('/favicon')) return NextResponse.next()
  // Share-card images from the opengraph-image file convention. These paths
  // carry a content hash and NO file extension, so the matcher below does not
  // exclude them the way it excludes /og-image.jpg. Without this bypass the
  // COMING_SOON rewrite hands the coming-soon HTML to every social platform
  // that fetches the card, which is exactly what happened when the metadata
  // stopped pointing at the static jpeg.
  if (pathname.includes('/opengraph-image') || pathname.includes('/twitter-image')) {
    return NextResponse.next()
  }

  return NextResponse.rewrite(new URL('/coming-soon', request.url))
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|.*\\.(?:ico|png|jpg|jpeg|svg|webp|woff2?|ttf)).*)'],
}
