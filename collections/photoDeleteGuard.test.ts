import { describe, it, expect, vi } from 'vitest'

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

import { blockDeletingUsedPhoto } from './photoDeleteGuard'
import { Photos } from './Photos'

// The database will not let a gallery row lose its photo (the column cannot be empty), so
// deleting a photo that is in a gallery failed with no explanation. It is now refused with
// the galleries named.
const run = (galleries: { title: string }[], find = vi.fn().mockResolvedValue({ docs: galleries })) => ({
  find,
  result: blockDeletingUsedPhoto({ id: 7, req: { payload: { find } } } as unknown as Parameters<typeof blockDeletingUsedPhoto>[0]),
})

describe('deleting a photo', () => {
  it('is refused while a gallery uses it, naming the gallery', async () => {
    await expect(run([{ title: 'Smith wedding' }]).result).rejects.toMatchObject({
      status: 409,
      isPublic: true,
      message: 'This photo is in the gallery "Smith wedding". Remove it from that gallery first, then delete it.',
    })
  })

  it('names every gallery that uses it', async () => {
    await expect(run([{ title: 'Smith wedding' }, { title: 'Favorites' }]).result).rejects.toThrow(
      'This photo is in the galleries "Smith wedding" and "Favorites". Remove it from those galleries first, then delete it.',
    )
  })

  it('goes ahead when no gallery uses it', async () => {
    const { result, find } = run([])

    await expect(result).resolves.toBeUndefined()
    expect(find).toHaveBeenCalledWith(expect.objectContaining({ collection: 'galleries', where: { 'photos.photo': { equals: 7 } } }))
  })

  it('is checked by the Photos collection', () => {
    expect(Photos.hooks?.beforeDelete).toContain(blockDeletingUsedPhoto)
  })
})
