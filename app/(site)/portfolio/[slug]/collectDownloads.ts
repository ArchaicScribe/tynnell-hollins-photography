export type DownloadPhoto = {
  id: number
  filename: string | null
  filesize?: number | null
}

// A zip is built in the browser's memory, and a phone gives up well short of a gigabyte.
const PART_BYTES = 250 * 1024 * 1024
const UNKNOWN_BYTES = 10 * 1024 * 1024

/** The photos in album order, cut into groups small enough to zip one at a time. */
export function splitIntoParts(photos: DownloadPhoto[]): DownloadPhoto[][] {
  const parts: DownloadPhoto[][] = [[]]
  let size = 0
  for (const photo of photos) {
    const bytes = photo.filesize ?? UNKNOWN_BYTES
    if (size + bytes > PART_BYTES && parts[parts.length - 1].length > 0) {
      parts.push([])
      size = 0
    }
    parts[parts.length - 1].push(photo)
    size += bytes
  }
  return parts
}

export type CollectedDownloads = {
  files: Record<string, Uint8Array>
  // The photos in the files that count against a download limit.
  counted: number[]
  failed: number
  // A 401 means the gallery password cookie is missing or stale. Every later
  // request would fail the same way, so collection stops at the first one.
  unauthorized: boolean
}

/**
 * Fetches each photo through the gallery-scoped download proxy and returns the
 * bytes keyed by a unique filename, plus how many could not be fetched. The
 * caller decides what to tell the visitor; nothing here fails silently.
 */
export async function collectDownloads(
  photos: DownloadPhoto[],
  gallerySlug: string,
  onProgress: (done: number) => void = () => {},
  fetchImpl: typeof fetch = fetch,
): Promise<CollectedDownloads> {
  const files: Record<string, Uint8Array> = {}
  const usedFilenames = new Set<string>()
  const counted: number[] = []
  let failed = 0

  for (let i = 0; i < photos.length; i++) {
    const photo = photos[i]
    const proxyUrl = `/api/photos/${photo.id}/download?gallery=${encodeURIComponent(gallerySlug)}`
    let res: Response
    try {
      res = await fetchImpl(proxyUrl)
    } catch {
      failed++
      onProgress(i + 1)
      continue
    }
    if (res.status === 401) {
      return { files, counted, failed: photos.length - Object.keys(files).length, unauthorized: true }
    }
    if (!res.ok) {
      failed++
      onProgress(i + 1)
      continue
    }

    let buf: ArrayBuffer
    try {
      buf = await res.arrayBuffer()
    } catch {
      // The connection dropped part way: this photo is missing, the rest still count.
      failed++
      onProgress(i + 1)
      continue
    }

    // Ensure unique filename within the zip.
    let base = photo.filename ?? `photo-${photo.id}.jpg`
    if (usedFilenames.has(base)) {
      const dot = base.lastIndexOf('.')
      const name = dot >= 0 ? base.slice(0, dot) : base
      const ext = dot >= 0 ? base.slice(dot) : ''
      base = `${name}-${i + 1}${ext}`
    }
    usedFilenames.add(base)
    files[base] = new Uint8Array(buf)
    if (res.headers?.get('x-download-counted') !== 'no') counted.push(photo.id)
    onProgress(i + 1)
  }

  return { files, counted, failed, unauthorized: false }
}
