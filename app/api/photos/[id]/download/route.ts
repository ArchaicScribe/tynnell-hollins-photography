import { type NextRequest, NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import type { Photo } from '@/payload-types'
import { cookies } from 'next/headers'
import { isGalleryExpired } from '@/app/lib/galleryExpiry'
import { r2OriginalsStore } from '@/app/lib/privateOriginals'
import { attachmentHeader } from '@/app/lib/contentDisposition'
import { checkGalleryToken, galleryCookieName } from '@/app/lib/galleryAccess'
import { claimDownload, downloadLimitOf } from '@/app/lib/galleryDownloads'

type Props = { params: Promise<{ id: string }> }

export async function GET(req: NextRequest, { params }: Props) {
  const { id } = await params
  const photoId = Number(id)
  if (!photoId || isNaN(photoId)) {
    return new NextResponse('Not found', { status: 404 })
  }

  // The gallery slug is required, not optional - it's what gates every
  // permission check below. Without it, this route would serve any photo by
  // ID with zero authorization, bypassing allowDownload, password protection,
  // and draft status entirely (photo IDs are small sequential integers, so
  // that would allow enumerating and downloading the entire photo library).
  const slug = req.nextUrl.searchParams.get('gallery')
  if (!slug) {
    return new NextResponse('Missing gallery parameter', { status: 400 })
  }

  const payload = await getPayload({ config })

  const { docs } = await payload.find({
    collection: 'galleries',
    where: { slug: { equals: slug } },
    depth: 0,
    limit: 1,
  })
  const gallery = docs[0]
  if (!gallery) return new NextResponse('Not found', { status: 404 })
  if (!gallery.allowDownload) return new NextResponse('Downloads not enabled', { status: 403 })
  if (gallery.status === 'draft') return new NextResponse('Not found', { status: 404 })
  if (isGalleryExpired(gallery.expiresAt)) return new NextResponse('Gallery has expired', { status: 403 })

  // Password-protected gallery: check cookie. With no password set it stays locked.
  if (gallery.isPasswordProtected) {
    const cookieStore = await cookies()
    const token = cookieStore.get(galleryCookieName(slug))?.value
    if (!gallery.password || !checkGalleryToken(slug, gallery.password, token)) {
      return new NextResponse('Unauthorized', { status: 401 })
    }
  }

  // Verify the requested photo actually belongs to this gallery - otherwise a
  // request could pair an arbitrary photo ID with the slug of any other
  // gallery that has allowDownload enabled, and download a photo from a
  // completely unrelated (possibly private, password-protected) gallery.
  const isMember = Array.isArray(gallery.photos) && gallery.photos.some(row => {
    const rowPhotoId = typeof row.photo === 'number' ? row.photo : row.photo?.id
    return rowPhotoId === photoId
  })
  if (!isMember) return new NextResponse('Not found', { status: 404 })

  // Look up the photo.
  let photo: Photo
  try {
    photo = await payload.findByID({ collection: 'photos', id: photoId, depth: 0 }) as Photo
  } catch {
    return new NextResponse('Not found', { status: 404 })
  }
  if (!photo) return new NextResponse('Not found', { status: 404 })

  // TYN-11: the public file is only a display-size copy. The download is the
  // full-resolution original, kept in the private bucket. Photos uploaded
  // before that existed have no originalKey until the backfill moves them,
  // and are still served from their public file.
  //
  // originalKey is only readable by signed-in users, and this route serves
  // gallery clients. It sees the key because the local API skips field
  // access by default: pass overrideAccess: false to that lookup and every
  // photo would quietly fall through to its public display copy below.
  let body: ReadableStream<Uint8Array> | null
  let contentType: string
  if (photo.originalKey) {
    try {
      const original = await r2OriginalsStore().get(photo.originalKey)
      body = original.body
      contentType = original.contentType
    } catch (err) {
      // Never fall back to the public copy: the client would silently get a
      // smaller file than the one they are entitled to.
      console.error(`[photos/download] could not read private original "${photo.originalKey}" for photo ${photoId}:`, err)
      return new NextResponse('Failed to fetch photo', { status: 502 })
    }
  } else {
    const sourceUrl = photo.url
    if (!sourceUrl) return new NextResponse('Photo has no URL', { status: 404 })
    const upstream = await fetch(sourceUrl)
    if (!upstream.ok) return new NextResponse('Failed to fetch photo', { status: 502 })
    body = upstream.body
    contentType = upstream.headers.get('content-type') ?? 'image/jpeg'
  }

  // Claimed only once storage has the file, so a failed fetch does not use up a download. Someone
  // signed in to the studio is checking the gallery, not spending the client's downloads.
  // A HEAD request (Next answers it with this handler) saves nothing, so it claims nothing.
  const limit = downloadLimitOf(gallery)
  let counted = true
  if (limit !== null && req.method === 'GET') {
    const { user } = await payload.auth({ headers: req.headers })
    counted = !user
    if (counted && !(await claimDownload(payload, gallery.id, photoId, limit))) {
      await body?.cancel()
      return new NextResponse('Download limit reached', { status: 403 })
    }
  }

  const ext = contentType.split('/')[1]?.split(';')[0] ?? 'jpg'
  const filename = photo.filename ?? `photo-${photoId}.${ext}`

  return new NextResponse(body, {
    headers: {
      'Content-Type': contentType,
      'Content-Disposition': attachmentHeader(filename),
      'Cache-Control': 'private, no-store',
      // Tells the gallery page to leave its count alone.
      ...(counted ? {} : { 'X-Download-Counted': 'no' }),
    },
  })
}
