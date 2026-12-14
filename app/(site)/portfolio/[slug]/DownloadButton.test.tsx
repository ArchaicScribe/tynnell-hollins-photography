// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { unzipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DownloadAllButton } from './DownloadButton'

const MB = 1024 * 1024
const photo = (id: number, filesize: number | null) => ({ id, filename: `p${id}.jpg`, url: null, filesize })

const saved: { name: string; blob: Blob }[] = []
let latest: Blob

const namesIn = async (blob: Blob) => {
  const bytes = await new Promise<ArrayBuffer>((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.readAsArrayBuffer(blob)
  })
  return Object.keys(unzipSync(new Uint8Array(bytes)))
}

beforeEach(() => {
  saved.length = 0
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer })))
  URL.createObjectURL = vi.fn((blob) => { latest = blob as Blob; return 'blob:zip' })
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    saved.push({ name: this.download, blob: latest })
  })
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('downloading a client gallery', () => {
  it('saves a large gallery as several files that hold every photo once', async () => {
    // 1 GB of photos: more than a phone can zip in one go.
    const photos = Array.from({ length: 10 }, (_, i) => photo(i + 1, 100 * MB))
    render(<DownloadAllButton gallerySlug="smith" galleryTitle="Smith Wedding" photos={photos} />)

    for (let file = 1; file <= 5; file++) {
      fireEvent.click(screen.getByRole('button'))
      await waitFor(() => expect(saved).toHaveLength(file))
      await waitFor(() => expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(false))
    }

    expect(saved.map((s) => s.name)).toEqual([1, 2, 3, 4, 5].map((n) => `Smith-Wedding-${n}-of-5.zip`))
    const everything = (await Promise.all(saved.map((s) => namesIn(s.blob)))).flat()
    expect(everything).toEqual(photos.map((p) => p.filename))
  })

  it('offers the same file again when some of its photos did not arrive', async () => {
    const photos = Array.from({ length: 4 }, (_, i) => photo(i + 1, 100 * MB))
    // The connection drops for the second photo, once.
    vi.mocked(fetch)
      .mockResolvedValueOnce({ ok: true, status: 200, arrayBuffer: async () => new Uint8Array([1]).buffer } as Response)
      .mockRejectedValueOnce(new Error('network'))
    render(<DownloadAllButton gallerySlug="smith" galleryTitle="Smith Wedding" photos={photos} />)

    for (let press = 1; press <= 2; press++) {
      fireEvent.click(screen.getByRole('button'))
      await waitFor(() => expect(saved).toHaveLength(press))
      await waitFor(() => expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(false))
    }

    expect(saved[1].name).toBe('Smith-Wedding-1-of-2.zip')
    expect(await namesIn(saved[1].blob)).toEqual(['p1.jpg', 'p2.jpg'])
  })

  it('still saves a small gallery as one file', async () => {
    render(<DownloadAllButton gallerySlug="smith" galleryTitle="Smith Wedding" photos={[photo(1, 4 * MB), photo(2, 4 * MB)]} />)

    fireEvent.click(screen.getByRole('button', { name: /download all \(2\)/i }))
    await waitFor(() => expect(saved).toHaveLength(1))

    expect(saved[0].name).toBe('Smith-Wedding.zip')
    expect(await namesIn(saved[0].blob)).toEqual(['p1.jpg', 'p2.jpg'])
  })
})
