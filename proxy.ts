import { createHash } from 'crypto'
import { jwtVerify } from 'jose'
import { NextRequest, NextResponse } from 'next/server'

// The contents of the sign-in cookie when it is one this site issued and has not run out, else
// null. Payload signs with the first 32 characters of the SHA-256 of PAYLOAD_SECRET.
async function readSession(token: string | undefined): Promise<Record<string, unknown> | null> {
  const secret = process.env.PAYLOAD_SECRET
  if (!token || !secret) return null
  const key = new TextEncoder().encode(createHash('sha256').update(secret).digest('hex').slice(0, 32))
  try {
    return (await jwtVerify(token, key, { algorithms: ['HS256'] })).payload
  } catch {
    return null
  }
}

// Pages that need a finished account. A new person's emailed password only gets them as far as
// choosing their own.
const STUDIO_PAGES = ['/studio', '/studio-manager', '/builder', '/design', '/site-settings', '/gallery-editor', '/photo-library', '/blog-editor', '/availability']
// The only routes open to them: their own account, signing out, and the admin's saved screen
// preferences. Not the user list or anyone else's account.
const ACCOUNT_API = ['/api/users/me', '/api/users/refresh-token', '/api/users/logout', '/api/payload-preferences']
const inFolder = (pathname: string, folder: string) => pathname === folder || pathname.startsWith(`${folder}/`)
// What a visitor can still reach under Coming Soon: the landing page, signing in, the studio
// screens (each checks the sign-in itself) and the API behind them and the inquiry form.
// Whole folders only, so a page that merely starts with one of these words stays hidden.
const OPEN_BEFORE_LAUNCH = ['/coming-soon', '/manifest.webmanifest', '/admin', '/studio', '/studio-manager', '/gallery-editor', '/photo-library', '/availability', '/builder', '/blog-editor', '/api', '/_next']

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Redirect bare /admin to the standalone studio dashboard
  if (pathname === '/admin' || pathname === '/admin/') {
    return NextResponse.redirect(new URL('/studio', request.url))
  }

  const session = await readSession(request.cookies.get('payload-token')?.value)

  // Payload also takes a sign-in from the Authorization header, ahead of the cookie.
  const sent = request.headers.get('authorization')?.match(/^(?:JWT|Bearer) (.*)$/)?.[1]
  const owing = [await readSession(sent), session].find((s) => s?.mustChangePassword === true)

  // Someone still on the password from their invite email. Payload's own pages stay open, since
  // the prompt to choose one lives there, and so do the account routes it saves through.
  if (owing) {
    if (STUDIO_PAGES.some((folder) => inFolder(pathname, folder))) {
      return NextResponse.redirect(new URL('/admin/account', request.url))
    }
    const open = [...ACCOUNT_API, `/api/users/${owing.id}`]
    if (inFolder(pathname, '/api') && !open.some((folder) => inFolder(pathname, folder))) {
      return NextResponse.json({ error: 'Set your new password first.' }, { status: 403 })
    }
  }

  if (process.env.COMING_SOON !== 'true') {
    // The site is open: an old link to the landing page must not say it is still on its way.
    if (pathname === '/coming-soon') return NextResponse.redirect(new URL('/', request.url), 307)
    return NextResponse.next()
  }
  // Signed-in people bypass Coming Soon, so they can check the real site and the
  // admin Live Preview pane (TYN-200) shows the actual public page instead of the
  // coming-soon screen. The front address is the exception: typed, bookmarked or
  // followed from elsewhere it shows everyone the landing page, so the studio sees
  // what a customer sees. It opens the home page only for a click or a preview that
  // started on this site, which the browser reports in Sec-Fetch-Site.
  // Every studio page and route still checks the sign-in itself.
  const asACustomer = pathname === '/' && request.headers.get('sec-fetch-site') !== 'same-origin'
  if (session && !asACustomer) return NextResponse.next()
  // Nothing can be booked or paid for before launch.
  if (inFolder(pathname, '/api/checkout')) {
    return NextResponse.json({ error: 'Booking is not open yet.' }, { status: 403 })
  }
  if (OPEN_BEFORE_LAUNCH.some((folder) => inFolder(pathname, folder))) return NextResponse.next()
  // Share-card images from the opengraph-image file convention. These paths
  // carry a content hash and NO file extension, so the matcher below does not
  // exclude them the way it excludes /og-image.jpg. Without this bypass the
  // COMING_SOON rewrite hands the coming-soon HTML to every social platform
  // that fetches the card, which is exactly what happened when the metadata
  // stopped pointing at the static jpeg.
  if (pathname.includes('/opengraph-image') || pathname.includes('/twitter-image')) {
    return NextResponse.next()
  }

  // The link to a client's gallery. It is served on its own, without the website around it,
  // and only a password protected gallery opens there.
  const gallery = pathname.match(/^\/portfolio\/([a-z0-9-]+)$/)?.[1]
  if (gallery) return NextResponse.rewrite(new URL(`/private-gallery/${gallery}`, request.url))

  return NextResponse.rewrite(new URL('/coming-soon', request.url))
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|.*\\.(?:ico|png|jpg|jpeg|svg|webp|woff2?|ttf)).*)'],
}
