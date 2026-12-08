// The one shape of temporary key /api/upload-presign makes: temp/<uuid>-<time>.<image type>.
// Ingest reads and then deletes the key it is given, so it accepts nothing else.
const UPLOAD_KEY = /^temp\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-\d+\.(jpg|png|webp|gif)$/

export function isUploadKey(key: unknown): key is string {
  return typeof key === 'string' && UPLOAD_KEY.test(key)
}

// The largest photo the studio takes. The upload link is signed for the file's own size, so
// storage refuses anything bigger than what was declared and checked.
export const MAX_PHOTO_BYTES = 200 * 1024 * 1024
