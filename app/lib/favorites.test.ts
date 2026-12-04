import { describe, it, expect, beforeEach } from 'vitest'
import { changesSinceSent, readFavCookie, setFavorite, signFavCookie } from './favorites'

// The favorites routes cover the ordinary use (app/api/favorites/favorites.test.ts). These are
// the cases that only these rules decide.

beforeEach(() => {
  process.env.PAYLOAD_SECRET = 'test-secret'
})

describe("the cookie that ties a browser to a client's list", () => {
  it('is refused when changed by hand, made for another gallery, or unreadable', () => {
    const value = signFavCookie('smith-wedding', 17)

    expect(readFavCookie('smith-wedding', value)).toBe(17)
    expect(readFavCookie('smith-wedding', value.replace(/^17\./, '18.'))).toBeNull()
    expect(readFavCookie('jones-family', value)).toBeNull()
    expect(readFavCookie('smith-wedding', 'abc.def')).toBeNull()
  })

  it('is refused when there is no signing secret to check it with', () => {
    const value = signFavCookie('smith-wedding', 17)
    delete process.env.PAYLOAD_SECRET

    expect(readFavCookie('smith-wedding', value)).toBeNull()
  })
})

describe('the limit on favorites', () => {
  const gallery = { galleryPhotoIds: [1, 2, 3, 4], limit: 2 }

  it('never stops a client taking one off', () => {
    expect(setFavorite([1, 2], 2, false, gallery)).toEqual({ ok: true, photoIds: [1] })
  })

  it('does not count a photo that has since left the gallery', () => {
    expect(setFavorite([1, 99], 2, true, gallery)).toEqual({ ok: true, photoIds: [1, 2] })
  })

  it('means no limit when set to 0', () => {
    expect(setFavorite([1, 2], 3, true, { ...gallery, limit: 0 })).toEqual({ ok: true, photoIds: [1, 2, 3] })
  })
})

describe('what changed since the list was sent', () => {
  it('does not count the same photos in another order', () => {
    expect(changesSinceSent([2, 1], [1, 2])).toEqual({ added: [], removed: [] })
  })
})
