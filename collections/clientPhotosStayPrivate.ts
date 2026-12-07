import type { CollectionAfterChangeHook, CollectionBeforeDeleteHook, PayloadRequest } from 'payload'
import type { Gallery } from '@/payload-types'
import { isGalleryExpired } from '@/app/lib/galleryExpiry'
import { galleryPhotoIds } from '@/app/lib/galleryVisibility'

// A client's gallery: behind a password, or past its end date. A draft is not counted, since she
// may be trying out photos that are already in her portfolio.
const isClientGallery = (gallery: Gallery | undefined): gallery is Gallery =>
  Boolean(gallery) && (gallery!.isPasswordProtected === true || isGalleryExpired(gallery!.expiresAt))

// Public photo lists hide a client's photos only while they sit in a private gallery, so a photo
// that leaves its last gallery loses its category and cannot turn up there. A photo she put on
// the homepage is public by her own choice and is left alone.
async function keepOffPublicLists(req: PayloadRequest, leaving: number[], galleries: Gallery[]) {
  const stillHeld = new Set(galleries.flatMap(galleryPhotoIds))
  const loose = leaving.filter((id) => !stillHeld.has(id))
  if (loose.length === 0) return
  const { errors } = await req.payload.update({
    collection: 'photos',
    where: { and: [{ id: { in: loose } }, { featured: { not_equals: true } }] },
    data: { category: null },
    req,
  })
  // Stop the delete or save rather than let the photos become public.
  if (errors.length > 0) throw new Error(`Could not keep client photos private: ${errors[0].message}`)
}

const allGalleries = async (req: PayloadRequest) =>
  (await req.payload.find({ collection: 'galleries', depth: 0, limit: 1000, pagination: false, req })).docs

export const keepClientPhotosPrivateOnDelete: CollectionBeforeDeleteHook = async ({ id, req }) => {
  const gallery = (await req.payload.findByID({ collection: 'galleries', id, depth: 0, req })) as Gallery
  if (!isClientGallery(gallery)) return
  const others = (await allGalleries(req)).filter((other) => other.id !== gallery.id)
  await keepOffPublicLists(req, galleryPhotoIds(gallery), others)
}

export const keepClientPhotosPrivateOnChange: CollectionAfterChangeHook = async ({ doc, previousDoc, operation, req }) => {
  if (operation !== 'update' || !isClientGallery(previousDoc as Gallery)) return doc
  const kept = new Set(galleryPhotoIds(doc as Gallery))
  const removed = galleryPhotoIds(previousDoc as Gallery).filter((id) => !kept.has(id))
  if (removed.length > 0) await keepOffPublicLists(req, removed, await allGalleries(req))
  return doc
}
