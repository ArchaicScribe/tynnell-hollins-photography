// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'

// A stand-in for Payload's form: the field values live outside the component.
const form: Record<string, unknown> = {}
vi.mock('@payloadcms/ui', async () => {
  const { useState } = await import('react')
  return {
    useField: ({ path }: { path: string }) => {
      const [value, set] = useState(form[path])
      return { value, setValue: (next: unknown) => { form[path] = next; set(next) } }
    },
  }
})
let finishUpload: (id: number) => Promise<void>
const uploads: { category?: string | null }[] = []
vi.mock('@/app/lib/uploadPhoto', () => ({
  isUnsupportedImage: () => false,
  uploadPhotoToLibrary: (_file: File, opts: { category?: string | null } = {}) => {
    uploads.push(opts)
    return new Promise((resolve) => { finishUpload = (id) => act(async () => resolve({ id })) })
  },
}))

import { GalleryPhotoArranger } from './GalleryPhotoArranger'

const ids = () => (form.photos as { photo: number }[]).map((row) => row.photo)

beforeEach(() => {
  uploads.length = 0
  form.category = 'weddings'
  form.photos = [{ id: 'a', photo: 1 }, { id: 'b', photo: 2 }]
  form.coverPhoto = null
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{"docs":[]}', { status: 200 })))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const startUpload = async (container: HTMLElement) => {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement
  await act(async () => { fireEvent.change(input, { target: { files: [new File(['x'], 'new.jpg', { type: 'image/jpeg' })] } }) })
}

describe('gallery photos: editing while an upload runs', () => {
  it('adds the new photo after the others', async () => {
    const { container } = render(<GalleryPhotoArranger />)
    await startUpload(container)
    await finishUpload(3)

    expect(ids()).toEqual([1, 2, 3])
  })

  // A category is what puts a photo on the public portfolio.
  it('gives a client photo no category, even in a gallery that has one', async () => {
    const { container } = render(<GalleryPhotoArranger />)
    await startUpload(container)

    expect(uploads.map((opts) => opts.category)).toEqual([undefined])
  })

  // The upload used to put back the list it started with.
  it('keeps a photo removed during the upload removed', async () => {
    const { container } = render(<GalleryPhotoArranger />)
    await startUpload(container)
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove from gallery' })[0])
    await finishUpload(3)

    expect(ids()).toEqual([2, 3])
  })
})
