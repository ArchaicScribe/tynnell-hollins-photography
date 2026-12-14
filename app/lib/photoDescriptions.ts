// Server only: the written descriptions of the photos a builder page shows, by picture address.
// Blocks store only a picture's address, so this is where it is matched back to the photo.
import { getPayload } from 'payload'
import config from '@payload-config'
import { usableAlt } from '@/app/lib/photoAlt'

function addPictureAddresses(value: unknown, into: Set<string>): void {
  if (value && typeof value === 'object') Object.values(value).forEach((inner) => addPictureAddresses(inner, into))
  else if (typeof value === 'string' && /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(value)) into.add(value)
}

// Photos are matched by file name, which is unique to a photo. The domain in front of it is not
// fixed: a page keeps the address the photo had when it was placed.
function fileName(address: string): string {
  const last = address.split('?')[0].split('/').pop() ?? ''
  try {
    return decodeURIComponent(last)
  } catch {
    return last
  }
}

export async function photoDescriptions(pageData: unknown): Promise<Record<string, string>> {
  const onPage = new Set<string>()
  addPictureAddresses(pageData, onPage)
  const found: Record<string, string> = {}
  if (onPage.size === 0) return found

  try {
    const payload = await getPayload({ config })
    const { docs } = await payload.find({ collection: 'photos', depth: 0, pagination: false })
    const byFile = new Map<string, string>()
    for (const photo of docs) {
      const words = usableAlt(photo.alt)
      if (!words) continue
      for (const address of [photo.url, ...Object.values(photo.sizes ?? {}).map((size) => size?.url)]) {
        if (address) byFile.set(fileName(address), words)
      }
    }
    for (const address of onPage) {
      const words = byFile.get(fileName(address))
      if (words) found[address] = words
    }
  } catch (err) {
    // A page without descriptions is better than no page.
    console.error('[photo-descriptions] could not read the photos:', err)
  }
  return found
}
