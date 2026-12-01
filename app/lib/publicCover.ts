import type { Photo } from '@/payload-types'

type Size = { url?: string | null }

/** What a blog listing needs to show a cover. */
export type Cover = {
  alt?: string | null
  url?: string | null
  sizes?: { thumbnail?: Size; card?: Size; hero?: Size }
}

// The listing is public, so the rest of the photo record (file names, storage details) stays
// on the server. Anything that is not a loaded photo, such as a bare id, has no cover.
export function publicCover(value: number | Photo | null | undefined): Cover | null {
  if (typeof value !== 'object' || value === null) return null
  const size = (name: 'thumbnail' | 'card' | 'hero'): Size => ({ url: value.sizes?.[name]?.url })
  return {
    alt: value.alt,
    url: value.url,
    sizes: { thumbnail: size('thumbnail'), card: size('card'), hero: size('hero') },
  }
}
