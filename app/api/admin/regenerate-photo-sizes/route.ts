import { NextResponse } from 'next/server'
import { getPayload } from 'payload'
import { headers } from 'next/headers'
import config from '@payload-config'
import type { Photo } from '@/payload-types'
import { currentFinishSignature } from '@/app/lib/photoFinish'
import { r2OriginalsStore } from '@/app/lib/privateOriginals'
import { streamToBuffer } from '@/app/lib/r2Stream'
import { REUSE_ORIGINAL_KEY } from '@/collections/photoOriginals'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

// Maintenance route for TYN-344 (site-wide blurry photos): the hero/card
// imageSizes in collections/Photos.ts were bumped to higher resolutions with
// an explicit JPEG quality, but that only affects NEW uploads. This
// regenerates ONE existing photo's preview sizes from its original file,
// re-running the same sharp resize + treatment/sharpening/watermark pipeline the
// real ingest runs, so it ends up equivalent to a fresh upload. One photo
// per request (not a bulk loop) so it stays well inside Vercel's function
// time limit regardless of library size - call it once per photo ID from an
// authenticated admin session.
//
// With onlyIfStale the photo is left alone when it is already marked as finished with the
// current site design (Photo.finishSignature, see collections/photoSizePipeline.ts). That
// is what lets "Apply to all photos" resume an interrupted run and do nothing when
// nothing has changed. A photo made before the full-screen copy existed is rebuilt all the
// same. Without the flag it always rebuilds.
//
// Every request leaves one "[regenerate-photo-sizes]" line in the server log saying what
// happened, so a run that changed nothing can be traced (search the logs for that name).

function record(outcome: string, details: { id?: number | string; fullCopy?: boolean } = {}) {
  console.log(`[regenerate-photo-sizes] ${JSON.stringify({ outcome, ...details })}`)
}

async function fetchBuffer(url: string): Promise<Buffer> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`)
  return Buffer.from(await res.arrayBuffer())
}

export async function POST(request: Request) {
  let id: number | string | undefined
  try {
    const payload = await getPayload({ config })
    const headersList = await headers()
    const { user } = await payload.auth({ headers: headersList })
    if (!user) {
      record('not-signed-in')
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    let onlyIfStale = false
    try {
      const body = await request.json()
      id = body?.id
      onlyIfStale = body?.onlyIfStale === true
    } catch {
      record('bad-request')
      return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
    }
    if (!id) {
      record('bad-request')
      return NextResponse.json({ error: 'id is required' }, { status: 400 })
    }

    const photo = (await payload.findByID({ collection: 'photos', id, depth: 0 })) as Photo
    if (!photo?.url) {
      record('not-found', { id })
      return NextResponse.json({ error: 'Photo not found or has no url' }, { status: 404 })
    }

    const current = onlyIfStale && photo.sizes?.full?.filename && photo.finishSignature
    if (current && current === (await currentFinishSignature())) {
      record('skipped', { id })
      return NextResponse.json({ ok: true, id, skipped: true })
    }

    // TYN-11: saving with a file runs it through the private-original hooks,
    // which publish a display copy of it. So the source must be the private
    // original whenever one exists: rebuilding from the public display copy
    // would shrink every size for good. A photo not moved yet still has its
    // full-resolution file public, so rebuilding it is also what moves it
    // into the private bucket (the TYN-11 backfill).
    const buffer = photo.originalKey
      ? await streamToBuffer((await r2OriginalsStore().get(photo.originalKey)).body as unknown as AsyncIterable<Uint8Array>)
      : await fetchBuffer(photo.url)
    const saved = (await payload.update({
      collection: 'photos',
      id,
      data: {},
      // Builder pages and blog posts store photo URLs as plain strings, so
      // the rebuilt files must keep their names (Payload would otherwise
      // save first-dance-1.jpg and delete first-dance.jpg).
      overwriteExistingFiles: true,
      // Rebuilding from the private original itself: keep it where it is
      // rather than storing a second copy under a new key.
      ...(photo.originalKey ? { context: { [REUSE_ORIGINAL_KEY]: photo.originalKey } } : {}),
      file: {
        data: buffer,
        mimetype: photo.mimeType ?? 'image/jpeg',
        name: photo.filename ?? `photo-${id}.jpg`,
        size: buffer.length,
      },
      overrideAccess: false,
      user,
    })) as Photo
    // Colour treatment, sharpening and the watermark are applied by the Photos
    // collection itself after any rebuild of the sizes (collections/photoSizePipeline.ts).
    // Doing them here too would apply the (non-idempotent) treatment twice.

    record('rebuilt', { id, fullCopy: Boolean(saved?.sizes?.full?.filename) })
    return NextResponse.json({ ok: true, id })
  } catch (err) {
    console.error(`[regenerate-photo-sizes] failed for photo ${id ?? 'unknown'}:`, err)
    const message = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
