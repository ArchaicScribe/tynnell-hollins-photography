// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'

vi.mock('@payloadcms/ui', () => ({ useField: () => ({ value: [], setValue: () => {} }) }))

import { GalleryBulkPhotoPicker } from './GalleryBulkPhotoPicker'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('adding photos from the library', () => {
  // A slow answer for an earlier filter must not replace the one on screen.
  it('ignores an answer that arrives after a newer one', async () => {
    const asked: ((filename: string) => Promise<void>)[] = []
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) =>
      asked.push((filename) => act(async () => {
        resolve(new Response(JSON.stringify({ docs: [{ id: filename.length, filename, url: 'https://media.example/' + filename }], totalDocs: 1, totalPages: 1 }), { status: 200 }))
        // Reading the answer takes a turn of the event loop.
        await new Promise((done) => setTimeout(done, 20))
      })),
    )))
    render(<GalleryBulkPhotoPicker />)
    fireEvent.click(screen.getByRole('button', { name: '+ Add Multiple Photos' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Weddings' })) })

    await asked.at(-1)!('wedding.jpg')
    await asked[0]('everything.jpg')

    expect(screen.getByRole('img', { name: /wedding/ })).toBeTruthy()
    expect(screen.queryByRole('img', { name: /everything/ })).toBeNull()
  })
})
