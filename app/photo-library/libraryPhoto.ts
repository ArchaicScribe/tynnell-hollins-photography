// What the Photo Library keeps about each photo. The page and the list reloaded after an
// upload both go through toLibraryPhoto, so the grid always has the small web copies.

export type LibraryPhoto = {
  id: number
  filename: string | null
  url: string | null
  thumbUrl: string | null
  cardUrl: string | null
  category: string | null
  featured: boolean
  alt: string
  caption: string
  createdAt: string
  width?: number | null
  height?: number | null
}

type PhotoDoc = {
  id: number
  filename?: string | null
  url?: string | null
  sizes?: { thumbnail?: { url?: string | null }; card?: { url?: string | null } } | null
  category?: string | null
  featured?: boolean | null
  alt?: string | null
  caption?: string | null
  createdAt: string
  width?: number | null
  height?: number | null
}

export function toLibraryPhoto(p: PhotoDoc): LibraryPhoto {
  return {
    id: p.id,
    filename: p.filename ?? null,
    url: p.url ?? null,
    thumbUrl: p.sizes?.thumbnail?.url ?? p.sizes?.card?.url ?? p.url ?? null,
    cardUrl: p.sizes?.card?.url ?? p.url ?? null,
    category: p.category ?? null,
    featured: p.featured ?? false,
    alt: p.alt ?? '',
    caption: p.caption ?? '',
    createdAt: p.createdAt,
    width: p.width ?? null,
    height: p.height ?? null,
  }
}
