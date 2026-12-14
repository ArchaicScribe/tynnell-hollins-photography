// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import sharp from 'sharp'
import { shareCard } from './shareCard'

// The picture a link to the site shows in a text message or on social media.
// Only the download is faked: the picture itself is really drawn.

const MEDIA = 'https://media.example'
const hers = `${MEDIA}/bride-1200x900.jpg`
const fetchMock = vi.fn()

const red = () =>
  sharp({ create: { width: 1200, height: 900, channels: 3, background: '#d01010' } }).jpeg().toBuffer()

// The colour towards the top right, clear of the lettering.
async function topRight(picture: Buffer) {
  const { data } = await sharp(picture)
    .extract({ left: 1100, top: 40, width: 1, height: 1 })
    .raw()
    .toBuffer({ resolveWithObject: true })
  return { r: data[0], g: data[1], b: data[2] }
}

beforeEach(() => {
  vi.stubEnv('R2_PUBLIC_URL', MEDIA)
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('the link preview picture', () => {
  it('shows the photo she chose, at the size link previews expect', async () => {
    fetchMock.mockResolvedValue(new Response(new Uint8Array(await red())))

    const picture = await shareCard({ photoUrl: hers, title: 'Tynnell Hollins Photography' })

    expect(await sharp(picture).metadata()).toMatchObject({ format: 'jpeg', width: 1200, height: 630 })
    const colour = await topRight(picture)
    expect(colour.r).toBeGreaterThan(150)
    expect(colour.g).toBeLessThan(80)
  })

  it('still shows a photo when hers cannot be loaded', async () => {
    const usual = await shareCard({ photoUrl: '', title: 'Tynnell Hollins Photography' })
    expect(await sharp(usual).metadata()).toMatchObject({ width: 1200, height: 630 })

    fetchMock.mockResolvedValue(new Response('gone', { status: 404 }))
    expect((await shareCard({ photoUrl: hers, title: 'Tynnell Hollins Photography' })).equals(usual)).toBe(true)

    fetchMock.mockResolvedValue(new Response('not a picture'))
    expect((await shareCard({ photoUrl: hers, title: 'Tynnell Hollins Photography' })).equals(usual)).toBe(true)
  })

  it('never has the server fetch an address outside her photo storage', async () => {
    await shareCard({ photoUrl: 'http://169.254.169.254/latest/meta-data', title: 'Tynnell Hollins Photography' })
    await shareCard({ photoUrl: 'https://media.example.evil.test/x.jpg', title: 'Tynnell Hollins Photography' })

    expect(fetchMock).not.toHaveBeenCalled()
  })
})
