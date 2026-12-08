import { NextResponse } from 'next/server'
import { getPayload } from 'payload'
import { headers } from 'next/headers'
import config from '@payload-config'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { MAX_PHOTO_BYTES } from '@/app/lib/uploadKey'

export const dynamic = 'force-dynamic'

// MIME types accepted for presigned upload, with the extension each is stored under. The
// extension comes from the type, never from the file name, which could say anything.
// HEIC/HEIF are excluded: sharp on Vercel does not support them without
// native libheif, so the ingest step would crash with a 500. Tynnell
// should export/convert iPhone photos to JPEG before uploading.
const ALLOWED_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['image/gif', 'gif'],
])

// Extensions that map to unsupported formats, for a clear rejection message
const UNSUPPORTED_EXTENSIONS = new Set(['heic', 'heif', 'avif', 'tiff', 'tif', 'bmp'])

function buildS3Client(): S3Client {
  return new S3Client({
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID ?? '',
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? '',
    },
    region: 'auto',
    forcePathStyle: true,
  })
}

export async function POST(request: Request) {
  // Only authenticated Payload users (admin) may request presigned URLs
  const payload = await getPayload({ config })
  const headersList = await headers()
  const { user } = await payload.auth({ headers: headersList })
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let filename: string
  let contentType: string
  let size: unknown
  try {
    const body = await request.json()
    filename = body?.filename
    contentType = body?.contentType
    size = body?.size
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  }

  if (!filename || typeof filename !== 'string') {
    return NextResponse.json({ error: 'filename is required' }, { status: 400 })
  }

  // Check extension first so we can give a helpful message for HEIC files
  const ext = (filename.split('.').pop() ?? '').toLowerCase()
  if (UNSUPPORTED_EXTENSIONS.has(ext)) {
    return NextResponse.json(
      { error: `${ext.toUpperCase()} files are not supported. Please export as JPEG or PNG before uploading.` },
      { status: 415 }
    )
  }

  const storedExt = ALLOWED_TYPES.get(contentType)
  if (!storedExt) {
    return NextResponse.json(
      { error: `File type "${contentType}" is not supported. Please upload JPEG, PNG, WebP, or GIF files.` },
      { status: 415 }
    )
  }

  if (size === 0) {
    return NextResponse.json({ error: 'That file is empty. Export the photo again, then upload it.' }, { status: 400 })
  }
  // Only a page loaded before sizes were sent leaves it out.
  if (typeof size !== 'number' || !Number.isInteger(size) || size <= 0) {
    return NextResponse.json({ error: 'Please reload the page and try the upload again.' }, { status: 400 })
  }
  if (size > MAX_PHOTO_BYTES) {
    return NextResponse.json(
      { error: `That photo is too large (${Math.ceil(size / 1024 / 1024)} MB). The limit is 200 MB.` },
      { status: 413 }
    )
  }

  // Use a temp/ prefix with a UUID so the key is unguessable and easy to clean up
  const key = `temp/${crypto.randomUUID()}-${Date.now()}.${storedExt}`

  if (!process.env.R2_ACCOUNT_ID) {
    console.error('[upload-presign] R2_ACCOUNT_ID is not set')
    return NextResponse.json({ error: 'Storage is not configured' }, { status: 503 })
  }

  try {
    const s3 = buildS3Client()
    const command = new PutObjectCommand({
      Bucket: process.env.R2_BUCKET ?? 'tynnell-hollins-photos',
      Key: key,
      ContentType: contentType,
      ContentLength: size,
    })
    // 10-minute window: enough for a slow connection uploading a large RAW/JPEG
    // The type must be named in signableHeaders: otherwise only the host is signed and the
    // browser may send any Content-Type, including a web page.
    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 600, signableHeaders: new Set(['content-type']) })
    return NextResponse.json({ uploadUrl, key })
  } catch (err) {
    console.error('[upload-presign] failed to generate presigned URL:', err)
    return NextResponse.json({ error: 'Failed to generate upload URL' }, { status: 500 })
  }
}
