import type { Payload } from 'payload'

// A gallery's download limit (TYN-11). gallery_downloads holds one row per photo downloaded from
// a gallery, so saving the same photo again costs nothing. One count is shared by everyone who
// can open the gallery.

// Arbitrary, but fixed: the first key of the two-key advisory lock, so gallery ids cannot collide
// with the favorite list locks (7713).
const DOWNLOAD_LOCK_NAMESPACE = 7714

type Query = (text: string, params?: unknown[]) => Promise<{ rows: { photo_id?: number }[] }>
type Pool = { query: Query; connect: () => Promise<{ query: Query; release: () => void }> }

const poolOf = (payload: Payload) => (payload.db as unknown as { pool: Pool }).pool

const USED = 'SELECT photo_id FROM gallery_downloads WHERE gallery_id = $1'

/** The limit as a whole number, or null when the gallery has none (blank or 0). */
export function downloadLimitOf(gallery: { downloadLimit?: number | null }): number | null {
  const limit = Math.floor(gallery.downloadLimit ?? 0)
  return limit > 0 ? limit : null
}

/** The photos already downloaded from this gallery. */
export async function downloadedPhotoIds(payload: Payload, galleryId: number): Promise<number[]> {
  const { rows } = await poolOf(payload).query(USED, [galleryId])
  return rows.map(row => Number(row.photo_id))
}

/**
 * Records that `photoId` is being downloaded, unless the gallery has used its limit on other
 * photos. Returns whether the download may go ahead. The lock is held until the transaction
 * ends, so two devices cannot both take the last one.
 */
export async function claimDownload(payload: Payload, galleryId: number, photoId: number, limit: number): Promise<boolean> {
  const client = await poolOf(payload).connect()
  try {
    await client.query('BEGIN')
    await client.query('SELECT pg_advisory_xact_lock($1, $2)', [DOWNLOAD_LOCK_NAMESPACE, galleryId])
    const { rows } = await client.query(USED, [galleryId])
    const taken = rows.some(row => Number(row.photo_id) === photoId)
    const allowed = taken || rows.length < limit
    if (allowed && !taken) {
      await client.query('INSERT INTO gallery_downloads (gallery_id, photo_id) VALUES ($1, $2)', [galleryId, photoId])
    }
    await client.query('COMMIT')
    return allowed
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {})
    throw err
  } finally {
    client.release()
  }
}
