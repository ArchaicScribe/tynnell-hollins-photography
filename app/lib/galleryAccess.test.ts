import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { checkGalleryToken, makeGalleryToken, GALLERY_ACCESS_SECONDS } from './galleryAccess'

// The "password entered" cookie for a private album never ran out on the server: a copied
// cookie opened the album for as long as the password stayed the same.

const START = new Date('2026-12-02T12:00:00Z').getTime()
const LIFE = GALLERY_ACCESS_SECONDS * 1000

beforeEach(() => vi.stubEnv('PAYLOAD_SECRET', 'secret'))
afterEach(() => vi.unstubAllEnvs())

describe('private album access', () => {
  it('lasts 30 days and then runs out', () => {
    const token = makeGalleryToken('album', 'hash', START)

    expect(GALLERY_ACCESS_SECONDS).toBe(60 * 60 * 24 * 30)
    expect(checkGalleryToken('album', 'hash', token, START + LIFE - 1000)).toBe(true)
    expect(checkGalleryToken('album', 'hash', token, START + LIFE + 1000)).toBe(false)
  })

  it('cannot be extended by editing the date', () => {
    const [expires, signature] = makeGalleryToken('album', 'hash', START).split('.')
    const later = `${Number(expires) + LIFE}.${signature}`

    expect(checkGalleryToken('album', 'hash', later, START)).toBe(false)
  })

  it('belongs to one album and one password', () => {
    const token = makeGalleryToken('album', 'hash', START)

    expect(checkGalleryToken('other', 'hash', token, START)).toBe(false)
    expect(checkGalleryToken('album', 'changed', token, START)).toBe(false)
  })

  it.each([undefined, '', 'abc', 'a'.repeat(64), '123.', '.abc'])('refuses %j', (token) => {
    expect(checkGalleryToken('album', 'hash', token, START)).toBe(false)
  })
})
