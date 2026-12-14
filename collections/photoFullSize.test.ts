import { describe, it, expect } from 'vitest'
import { sizesOfAnUpload } from '@/test/photoSizesOfAnUpload'

// The full-screen view shows the "full" copy, so it has to hold the whole picture.
describe('the full-screen copy of a photo', () => {
  it('keeps the whole of an upright photo, scaled down', async () => {
    const { full } = await sizesOfAnUpload(3000, 4500)

    expect([full?.width, full?.height]).toEqual([1707, 2560])
  }, 30_000)

  // Some of her exports are small; they must not be left without one, or enlarged.
  it('is made for a small photo too, at its own size', async () => {
    const { full } = await sizesOfAnUpload(626, 313)

    expect([full?.width, full?.height]).toEqual([626, 313])
  }, 30_000)
})
