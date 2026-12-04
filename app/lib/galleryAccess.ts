import { createHmac, timingSafeEqual } from 'crypto'

// The "password entered" cookie for a protected album (gauth_<slug>). It carries its own end
// date, signed with it, so a copied cookie stops working then, and at once if the album's
// password changes.

export const GALLERY_ACCESS_SECONDS = 60 * 60 * 24 * 30

export const galleryCookieName = (slug: string) => `gauth_${slug}`

function sign(secret: string, slug: string, passwordHash: string, expires: number): string {
  return createHmac('sha256', secret).update(`gauth:${slug}:${passwordHash}:${expires}`).digest('hex')
}

export function makeGalleryToken(slug: string, passwordHash: string, now = Date.now()): string {
  const secret = process.env.PAYLOAD_SECRET
  if (!secret) throw new Error('PAYLOAD_SECRET env var is required')
  const expires = now + GALLERY_ACCESS_SECONDS * 1000
  return `${expires}.${sign(secret, slug, passwordHash, expires)}`
}

export function checkGalleryToken(slug: string, passwordHash: string, token: string | undefined, now = Date.now()): boolean {
  const secret = process.env.PAYLOAD_SECRET
  const match = token?.match(/^(\d{1,15})\.([0-9a-f]{64})$/)
  if (!secret || !match) return false
  const expires = Number(match[1])
  return expires > now && timingSafeEqual(Buffer.from(match[2]), Buffer.from(sign(secret, slug, passwordHash, expires)))
}
