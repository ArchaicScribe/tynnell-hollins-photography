import { describe, it, expect, vi, beforeEach } from 'vitest'

// Regenerating a photo's sizes re-saves it through Payload with its original
// file. Without overwriteExistingFiles, Payload sees the photo's own row already
// using that filename and renames the file to "name-1.jpg", then deletes the old
// original and sizes. Several places store the size URLs as plain strings (the page
// builder's image fields, the blog editor, menu cards), so every one of them would
// 404. This is the trap behind the missing "-1" About selfies, and the reason
// "Apply to all photos" must never ship without the flag.

const calls: string[] = []
const updateMock = vi.fn()
const findByIDMock = vi.fn()
const authMock = vi.fn()

vi.mock('payload', () => ({
  getPayload: async () => ({
    auth: authMock,
    findByID: findByIDMock,
    update: updateMock,
  }),
}))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('@aws-sdk/client-s3', () => ({ S3Client: class {} }))
const currentSignature = vi.fn()
vi.mock('@/app/lib/photoFinish', () => ({
  finishPhotoSizes: async () => void calls.push('finish'),
  currentFinishSignature: () => currentSignature(),
}))

// TYN-11: the full-resolution original lives in a private bucket.
const privateGet = vi.fn()
vi.mock('@/app/lib/privateOriginals', () => ({
  r2OriginalsStore: () => ({ get: privateGet, put: vi.fn(), delete: vi.fn() }),
}))
const moved = { id: 7, url: 'https://media.example.com/DSC07442-1.JPG', filename: 'DSC07442-1.JPG', mimeType: 'image/jpeg', originalKey: 'abc/DSC07442-1.JPG' }

const { POST } = await import('./route')

const request = (body: unknown) =>
  new Request('https://tynnellhollinsphotography.com/api/admin/regenerate-photo-sizes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

beforeEach(() => {
  calls.length = 0
  privateGet.mockReset()
  authMock.mockReset().mockResolvedValue({ user: { id: 1, role: 'admin' } })
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  currentSignature.mockReset().mockResolvedValue('sat=0.65;sharp=none;wm=none')
  updateMock.mockReset().mockResolvedValue({ id: 7, sizes: {} })
  findByIDMock.mockReset().mockResolvedValue({
    id: 7,
    url: 'https://media.example.com/DSC07442-1.JPG',
    filename: 'DSC07442-1.JPG',
    mimeType: 'image/jpeg',
  })
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer })))
})

describe('POST /api/admin/regenerate-photo-sizes', () => {
  it('keeps the photo under its own filename instead of renaming it name-1', async () => {
    const res = await POST(request({ id: 7 }))

    expect(res.status).toBe(200)
    const args = updateMock.mock.calls[0][0]
    expect(args.overwriteExistingFiles).toBe(true)
    expect(args.file.name).toBe('DSC07442-1.JPG')
  })

  it('rebuilds the sizes once and leaves treating, sharpening and watermarking to the Photos collection', async () => {
    // The collection finishes every rebuild itself (collections/photoSizePipeline.ts).
    // The treatment mutes again each time it runs, so doing it here as well would
    // mute these photos twice.
    const res = await POST(request({ id: 7 }))

    expect(res.status).toBe(200)
    expect(updateMock).toHaveBeenCalledTimes(1)
    expect(calls).toEqual([])
  })

  // Saving with a file publishes a display copy of it. Rebuilding from the public copy would
  // shrink the photo for good and replace the real original.
  it('rebuilds a photo from its private original, and keeps that original where it is', async () => {
    findByIDMock.mockResolvedValue(moved)
    privateGet.mockResolvedValue({ body: new Response('full-res-master').body, contentType: 'image/jpeg' })

    await POST(request({ id: 7 }))

    expect(privateGet).toHaveBeenCalledWith('abc/DSC07442-1.JPG')
    expect(fetch).not.toHaveBeenCalled()
    expect(updateMock.mock.calls[0][0].file.data.toString()).toBe('full-res-master')
    expect(updateMock.mock.calls[0][0].context).toEqual({ reuseOriginalKey: 'abc/DSC07442-1.JPG' })
  })

  // The public file of an older photo is still full size, so rebuilding is what moves it.
  it('rebuilds a photo not moved yet from its public file, to be stored privately', async () => {
    await POST(request({ id: 7 }))

    expect(privateGet).not.toHaveBeenCalled()
    expect(fetch).toHaveBeenCalled()
    expect(updateMock.mock.calls[0][0].context?.reuseOriginalKey).toBeUndefined()
  })

  it('does not touch the photo when its private original cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    findByIDMock.mockResolvedValue(moved)
    privateGet.mockRejectedValue(new Error('NoSuchKey'))

    const res = await POST(request({ id: 7 }))

    expect(res.status).toBe(500)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('reports a failed rebuild', async () => {
    updateMock.mockRejectedValue(new Error('storage error'))

    const res = await POST(request({ id: 7 }))

    expect(res.status).toBe(500)
  })

  // "Apply to all photos" asks for onlyIfStale so a run that was interrupted, or a second
  // click with nothing changed, skips the photos already finished with the current
  // settings. Without the flag the route always rebuilds, as it did before.
  describe('onlyIfStale', () => {
    const photo = (finishSignature: string | null) => ({
      id: 7,
      url: 'https://media.example.com/DSC07442-1.JPG',
      filename: 'DSC07442-1.JPG',
      mimeType: 'image/jpeg',
      finishSignature,
      sizes: { full: { filename: 'DSC07442-1-1707x2560-uncropped.jpg' } },
    })

    it('skips a photo already finished with the current settings, without downloading or rebuilding it', async () => {
      findByIDMock.mockResolvedValue(photo('sat=0.65;sharp=none;wm=none'))

      const res = await POST(request({ id: 7, onlyIfStale: true }))

      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({ ok: true, id: 7, skipped: true })
      expect(updateMock).not.toHaveBeenCalled()
      expect(fetch).not.toHaveBeenCalled()
    })

    // So that one press of "Apply to all photos" gives every older photo its full-screen copy.
    it('rebuilds a photo that has no full-screen copy yet, even at the current look', async () => {
      findByIDMock.mockResolvedValue({ ...photo('sat=0.65;sharp=none;wm=none'), sizes: { full: { filename: null } } })

      const res = await POST(request({ id: 7, onlyIfStale: true }))

      expect((await res.json()).skipped).toBeUndefined()
      expect(updateMock).toHaveBeenCalledTimes(1)
    })

    // A photo uploaded before the signature existed has none: it has to be rebuilt.
    it('rebuilds a photo not known to be finished', async () => {
      findByIDMock.mockResolvedValue(photo(null))

      const res = await POST(request({ id: 7, onlyIfStale: true }))

      expect(res.status).toBe(200)
      expect((await res.json()).skipped).toBeUndefined()
      expect(updateMock).toHaveBeenCalledTimes(1)
    })
  })

  // When a run of "Apply to all photos" changes nothing, the server log is the only way to see
  // why. On 2026-12-14 a run left no copies and there was nothing to trace.
  describe('what the server log says', () => {
    const PREFIX = '[regenerate-photo-sizes] '
    const records = () =>
      vi
        .mocked(console.log)
        .mock.calls.map(([line]) => String(line))
        .filter((line) => line.startsWith(PREFIX))
        .map((line) => JSON.parse(line.slice(PREFIX.length)))

    it('that a request was turned down because nobody was signed in', async () => {
      authMock.mockResolvedValue({ user: null })

      await POST(request({ id: 7 }))

      expect(records()).toEqual([{ outcome: 'not-signed-in' }])
    })

    it('that a photo was skipped as already finished', async () => {
      findByIDMock.mockResolvedValue({
        id: 7,
        url: 'https://media.example.com/DSC07442-1.JPG',
        finishSignature: 'sat=0.65;sharp=none;wm=none',
        sizes: { full: { filename: 'DSC07442-1-1707x2560-uncropped.jpg' } },
      })

      await POST(request({ id: 7, onlyIfStale: true }))

      expect(records()).toEqual([{ outcome: 'skipped', id: 7 }])
    })

    it('that a photo was rebuilt but came out with no full-screen copy', async () => {
      await POST(request({ id: 7 }))

      expect(records()).toEqual([{ outcome: 'rebuilt', id: 7, fullCopy: false }])
    })

    it('which photo failed', async () => {
      updateMock.mockRejectedValue(new Error('storage error'))

      await POST(request({ id: 7 }))

      expect(vi.mocked(console.error).mock.calls[0][0]).toContain('photo 7')
    })
  })
})
