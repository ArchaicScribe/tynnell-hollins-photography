import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import sharp from 'sharp'

// A photo's web renditions are finished after Payload makes them: colour treatment, sharpening,
// then the watermark, in place under the same file names. Only storage, the site design and the
// watermark download are faked; the pictures are really processed.

const getSiteDesignMock = vi.fn()
vi.mock('./siteDesign', () => ({ getSiteDesign: () => getSiteDesignMock() }))

const { finishBuffer, watermarkOnly, finishPhotoSizes, finishSignature } = await import('./photoFinish')

const NOTHING = { saturation: 1, sharpenSigma: null, watermark: null }
const MARK_URL = 'https://m.example/w.png'

const solid = (r: number, g: number, b: number, w = 8, h = 8) =>
  sharp({ create: { width: w, height: h, channels: 3, background: { r, g, b } } })
    .jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
    .toBuffer()

const whiteMark = () =>
  sharp({ create: { width: 50, height: 50, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } } }).png().toBuffer()

async function pixel(buf: Buffer, x?: number, y?: number): Promise<[number, number, number]> {
  const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true })
  const i = ((y ?? Math.floor(info.height / 2)) * info.width + (x ?? Math.floor(info.width / 2))) * info.channels
  return [data[i], data[i + 1], data[i + 2]]
}

const spread = ([r, g, b]: number[]) => Math.max(r, g, b) - Math.min(r, g, b)

describe('what each setting does to a picture', () => {
  // The muted look used to be a CSS saturate() filter, and has to stay the look she chose.
  it('colour treatment gives the same colours as the CSS saturate filter it replaced', async () => {
    const s = 0.65
    const [r, g, b] = [200, 60, 60]
    const expected = [
      (0.213 + 0.787 * s) * r + (0.715 - 0.715 * s) * g + (0.072 - 0.072 * s) * b,
      (0.213 - 0.213 * s) * r + (0.715 + 0.285 * s) * g + (0.072 - 0.072 * s) * b,
      (0.213 - 0.213 * s) * r + (0.715 - 0.715 * s) * g + (0.072 + 0.928 * s) * b,
    ]

    const out = await pixel(await finishBuffer(await solid(r, g, b), { ...NOTHING, saturation: s }, 90))

    out.forEach((value, i) => expect(Math.abs(value - expected[i])).toBeLessThanOrEqual(3))
  })

  it('sharpening darkens the dark side of an edge', async () => {
    const edge = await sharp({ create: { width: 40, height: 20, channels: 3, background: { r: 60, g: 60, b: 60 } } })
      .composite([{ input: { create: { width: 20, height: 20, channels: 3, background: { r: 200, g: 200, b: 200 } } }, left: 20, top: 0 }])
      .jpeg({ quality: 95, chromaSubsampling: '4:4:4' })
      .toBuffer()

    const after = await pixel(await finishBuffer(edge, { ...NOTHING, sharpenSigma: 1.8 }, 95), 17, 10)

    expect(after[0]).toBeLessThan((await pixel(edge, 17, 10))[0])
  })

  it('the watermark is laid on the bottom right corner', async () => {
    const out = await finishBuffer(await solid(128, 128, 128, 400, 200), { ...NOTHING, watermark: await whiteMark() }, 95)

    expect((await pixel(out, 350, 150))[0]).toBeGreaterThan(240)
    expect((await pixel(out, 60, 20))[0]).toBeLessThan(135)
  })
})

// The file keeps its name, so a PNG rewritten as a JPEG would be served as the wrong kind.
it('watermarking a PNG display copy keeps it a PNG', async () => {
  const png = await sharp({ create: { width: 400, height: 200, channels: 3, background: { r: 10, g: 120, b: 200 } } }).png().toBuffer()

  const out = await watermarkOnly(png, await whiteMark())

  expect((await sharp(out).metadata()).format).toBe('png')
})

describe("finishing a photo's stored sizes", () => {
  const sizes = {
    thumbnail: { filename: 'a-400x300.jpg', mimeType: 'image/jpeg' },
    card: { filename: 'a-1200x900.jpg', mimeType: 'image/jpeg' },
    hero: { filename: 'a-2560x1440.jpg', mimeType: 'image/jpeg' },
    full: { filename: 'a-400x200-uncropped.jpg', mimeType: 'image/jpeg' },
  }
  const uploads = new Map<string, Buffer>()
  const downloads: string[] = []
  const send = vi.fn()
  const design = (over: object = {}) =>
    ({ photoTreatment: 'bw', sharpeningLevel: 'none', watermarkEnabled: false, watermarkUrl: MARK_URL, ...over }) as never
  const run = (s: Parameters<typeof finishPhotoSizes>[0]['sizes'] = sizes) => finishPhotoSizes({ s3: { send } as never, bucket: 'b', sizes: s })

  beforeEach(async () => {
    const original = await solid(200, 60, 60, 400, 200)
    uploads.clear()
    downloads.length = 0
    send.mockReset().mockImplementation(async (command: { constructor: { name: string }; input: { Key: string; Body?: Buffer } }) => {
      if (command.constructor.name === 'PutObjectCommand') {
        uploads.set(command.input.Key, command.input.Body!)
        return {}
      }
      downloads.push(command.input.Key)
      return { Body: (async function* () { yield original })() }
    })
    vi.stubEnv('R2_PUBLIC_URL', 'https://m.example')
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(await whiteMark())))
    getSiteDesignMock.mockReset().mockResolvedValue(design())
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  // Running the treatment twice on one file would mute it twice, so each is read and written once.
  it('treats every size once, under the same file name, and reports the look it now has', async () => {
    const all = { sharpeningLevel: 'moderate', watermarkEnabled: true }
    getSiteDesignMock.mockResolvedValue(design(all))

    expect(await run()).toBe(finishSignature(design(all)))

    const names = ['a-400x300.jpg', 'a-1200x900.jpg', 'a-2560x1440.jpg', 'a-400x200-uncropped.jpg']
    expect(downloads).toEqual(names)
    expect([...uploads.keys()]).toEqual(names)
    for (const name of names) {
      expect.soft(spread(await pixel(uploads.get(name)!, 20, 20)), name).toBeLessThanOrEqual(3)
      expect.soft((await pixel(uploads.get(name)!, 350, 150))[0], name).toBeGreaterThan(240)
    }
  })

  it('leaves the files untouched when every setting is off', async () => {
    getSiteDesignMock.mockResolvedValue(design({ photoTreatment: 'color' }))

    expect(await run()).toBe(finishSignature(design({ photoTreatment: 'color' })))

    expect(send).not.toHaveBeenCalled()
  })

  // No signature means "Apply to all photos" will come back to this one.
  it('carries on past a size that fails, and does not call the photo up to date', async () => {
    send.mockRejectedValueOnce(new Error('R2 hiccup'))

    expect(await run()).toBeNull()

    expect([...uploads.keys()]).toEqual(['a-1200x900.jpg', 'a-2560x1440.jpg', 'a-400x200-uncropped.jpg'])
  })

  it.each([
    ['cannot be downloaded', () => new Response('nope', { status: 404 })],
    ['is not a picture', () => new Response('<html>502 Bad Gateway</html>')],
  ])('still treats the photo when the watermark %s, and does not call it up to date', async (_why, reply) => {
    getSiteDesignMock.mockResolvedValue(design({ watermarkEnabled: true }))
    vi.mocked(fetch).mockResolvedValue(reply())

    expect(await run()).toBeNull()

    expect(uploads.size).toBe(Object.keys(sizes).length)
    expect(spread(await pixel(uploads.get('a-1200x900.jpg')!, 20, 20))).toBeLessThanOrEqual(3)
  })

  // TYN-11: the photo's own public file is a display copy (the original is private). Without a
  // watermark it would be the best free copy of the photo.
  describe('the public display copy', () => {
    const main = { filename: 'a.jpg', mimeType: 'image/jpeg' }
    const withMain = (s: Parameters<typeof finishPhotoSizes>[0]['sizes'] = sizes) =>
      finishPhotoSizes({ s3: { send } as never, bucket: 'b', sizes: s, main })

    it('is watermarked but not recoloured, while the sizes get both', async () => {
      getSiteDesignMock.mockResolvedValue(design({ watermarkEnabled: true }))

      expect(await withMain()).toBe(finishSignature(design({ watermarkEnabled: true })))

      expect(spread(await pixel(uploads.get('a.jpg')!, 20, 20))).toBeGreaterThan(100)
      expect((await pixel(uploads.get('a.jpg')!, 350, 150))[1]).toBeGreaterThan(200)
      expect(spread(await pixel(uploads.get('a-400x300.jpg')!, 20, 20))).toBeLessThanOrEqual(3)
    })

    // A small photo has no sizes: its own file is all there is to protect.
    it('is watermarked even when the photo has no sizes', async () => {
      getSiteDesignMock.mockResolvedValue(design({ watermarkEnabled: true }))

      await withMain(null)

      expect([...uploads.keys()]).toEqual(['a.jpg'])
    })

    it('is left alone when there is no watermark', async () => {
      await withMain()

      expect(uploads.has('a.jpg')).toBe(false)
    })

    it('leaves the photo unmarked when its watermark could not be stored, and still finishes the sizes', async () => {
      getSiteDesignMock.mockResolvedValue(design({ watermarkEnabled: true }))
      send.mockRejectedValueOnce(new Error('R2 hiccup'))

      expect(await withMain()).toBeNull()

      expect([...uploads.keys()]).toEqual(['a-400x300.jpg', 'a-1200x900.jpg', 'a-2560x1440.jpg', 'a-400x200-uncropped.jpg'])
    })
  })

  it('does not rewrite a file it did not change', async () => {
    getSiteDesignMock.mockResolvedValue(design({ photoTreatment: 'color', watermarkEnabled: true }))
    vi.mocked(fetch).mockResolvedValue(new Response('<html>not a picture</html>'))

    await run()

    expect(uploads.size).toBe(0)
  })

  it('finishes only the sizes a photo has', async () => {
    await run({ thumbnail: sizes.thumbnail, card: null, hero: undefined })
    expect([...uploads.keys()]).toEqual(['a-400x300.jpg'])

    expect(await run(null)).toBeNull()
    expect(uploads.size).toBe(1)
  })
})

// "Apply to all photos" skips a photo whose signature matches, so each setting has to show in it.
describe('the finish signature', () => {
  it('changes when any of the settings changes', () => {
    const base = { photoTreatment: 'muted', sharpeningLevel: 'moderate', watermarkEnabled: true, watermarkUrl: MARK_URL }
    for (const change of [
      { photoTreatment: 'bw' },
      { sharpeningLevel: 'strong' },
      { watermarkUrl: 'https://m.example/other.png' },
      { watermarkEnabled: false },
    ]) {
      expect.soft(finishSignature({ ...base, ...change } as never), JSON.stringify(change)).not.toBe(finishSignature(base as never))
    }
  })
})
