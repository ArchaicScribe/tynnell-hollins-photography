import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { saturationMatrix } from './photoFinish'
import { isStoredFileUrl } from './r2'

// Server-only. Draws the picture a link to the site shows in a text message or on
// social media: a photo with the studio's name over its lower left.
//
// The photo is the one chosen in Site Settings, or else the bride on the path. The
// lettering is a ready-made picture (scripts/render-share-lettering.mjs), because
// the server cannot draw text in the site's own fonts.

const WIDTH = 1200
const HEIGHT = 630

// The name drawn in lettering.png. A renamed business gets the photo alone rather
// than the old name over it.
const LETTERED_NAME = 'Tynnell Hollins Photography'

// The steps below hand PNG to each other, so the photo is compressed only once, at the end.
const between = { compressionLevel: 1 }

const usualPhoto = async () =>
  // The slice of the full photo that keeps her head to hem, clear of the lettering.
  sharp(await readFile(join(process.cwd(), 'public/hero-background.jpg')))
    .extract({ left: 0, top: 290, width: 2560, height: 1344 })
    .resize(WIDTH, HEIGHT)
    .png(between)
    .toBuffer()

/**
 * The chosen photo cut to shape and toned like the photos on the site, or null when
 * there is none or it cannot be used.
 */
async function chosenPhoto(url: string, saturation: number): Promise<Buffer | null> {
  // The address comes from the database, so only our own storage is ever fetched.
  if (!url || !isStoredFileUrl(url)) return null
  try {
    const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8000) })
    if (!res.ok) throw new Error(`answered ${res.status}`)
    const { data, info } = await sharp(Buffer.from(await res.arrayBuffer()))
      .rotate()
      .resize(WIDTH, HEIGHT, { fit: 'outside' })
      // See-through parts would otherwise turn black.
      .flatten({ background: '#e4e2d8' })
      .png(between)
      .toBuffer({ resolveWithObject: true })
    const cut = sharp(data).extract({
      left: Math.round((info.width - WIDTH) / 2),
      // Faces sit high, so a tall photo loses far more from the bottom than the top.
      // sharp's own "attention" crop was tried and cut heads off.
      top: Math.round((info.height - HEIGHT) * 0.2),
      width: WIDTH,
      height: HEIGHT,
    })
    return await cut.toColourspace('srgb').recomb(saturationMatrix(saturation)).png(between).toBuffer()
  } catch (err) {
    console.warn('[share-card] could not use the chosen photo:', err)
    return null
  }
}

export async function shareCard({
  photoUrl,
  title,
  saturation = 1,
}: {
  photoUrl: string
  title: string
  saturation?: number
}): Promise<Buffer> {
  const photo = (await chosenPhoto(photoUrl, saturation)) ?? (await usualPhoto())
  const lettering =
    title.trim() === LETTERED_NAME
      ? [{ input: await readFile(join(process.cwd(), 'assets/share-card/lettering.png')) }]
      : []
  // JPEG keeps it small enough for the apps that refuse large preview pictures.
  return sharp(photo).composite(lettering).jpeg({ quality: 86, mozjpeg: true }).toBuffer()
}
