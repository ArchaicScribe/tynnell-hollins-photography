import { APIError, type CollectionBeforeDeleteHook } from 'payload'

// A gallery row cannot lose its photo (the column is required, while the foreign key tries to
// empty it), so deleting a photo that is in a gallery fails in the database with no reason
// given. Refuse it first and say which galleries to take it out of; nothing disappears from a
// client's gallery by surprise.
const list = (names: string[]) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`)

export const blockDeletingUsedPhoto: CollectionBeforeDeleteHook = async ({ id, req }) => {
  const { docs } = await req.payload.find({
    collection: 'galleries',
    where: { 'photos.photo': { equals: id } },
    depth: 0,
    limit: 20,
    req,
  })
  if (docs.length === 0) return
  const one = docs.length === 1
  const names = list(docs.map((gallery) => `"${gallery.title}"`))
  throw new APIError(
    `This photo is in the ${one ? 'gallery' : 'galleries'} ${names}. Remove it from ${one ? 'that gallery' : 'those galleries'} first, then delete it.`,
    409,
    undefined,
    true,
  )
}
