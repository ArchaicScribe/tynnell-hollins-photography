// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup, waitFor } from '@testing-library/react'

vi.mock('next/link', () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }))

// A stand-in for Payload's form: the saved values, as the form holds them.
const form: Record<string, unknown> = {}
vi.mock('@payloadcms/ui', async () => {
  const { useState } = await import('react')
  return {
    useField: ({ path }: { path: string }) => {
      const [value, set] = useState(form[path])
      return { value, setValue: (next: unknown) => { form[path] = next; set(next) } }
    },
    useFormFields: (pick: (state: [Record<string, { value: unknown }>]) => unknown) =>
      pick([Object.fromEntries(Object.entries(form).map(([key, value]) => [key, { value }]))]),
    useDocumentInfo: () => ({ id: 5 }),
  }
})

import { PhotoGridView } from './PhotoGridView'
import { GalleryPhotoArranger } from './GalleryPhotoArranger'

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
const list = (docs: unknown[]) => reply(200, { docs, totalDocs: docs.length, totalPages: 1 })
const api = (answer: (url: string) => Response) => vi.stubGlobal('fetch', vi.fn(async (url: string) => answer(String(url))))

beforeEach(() => {
  for (const key of Object.keys(form)) delete form[key]
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('uploads that do not go through', () => {
  // Windows gives HEIC files no type, so they were filtered out before anything could explain.
  it('explains why an iPhone HEIC photo was not uploaded', async () => {
    api(() => list([]))
    render(<PhotoGridView />)
    await act(async () => {
      fireEvent.drop(screen.getByRole('button', { name: /upload photos by dragging/i }), {
        dataTransfer: { files: [new File(['x'], 'IMG_1.HEIC', { type: '' })] },
      })
    })

    expect(await screen.findByText(/HEIC files are not supported/)).toBeTruthy()
  })

  // The upload link is only made for a stated size, so a screen that leaves it out cannot upload.
  it('says how big each photo is when asking to upload it from the photo grid', async () => {
    const asked: unknown[] = []
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url) !== '/api/upload-presign') return list([])
      asked.push(JSON.parse(String(init?.body)))
      return reply(500, { error: 'Could not start the upload.' })
    }))
    render(<PhotoGridView />)
    await act(async () => {
      fireEvent.drop(screen.getByRole('button', { name: /upload photos by dragging/i }), {
        dataTransfer: { files: [new File(['abc'], 'a.jpg', { type: 'image/jpeg' })] },
      })
    })

    await waitFor(() => expect(asked).toEqual([expect.objectContaining({ size: 3 })]))
  })

  it('names every gallery photo that failed', async () => {
    api((url) => (url === '/api/upload-presign' ? reply(500, { error: 'Could not start the upload.' }) : list([])))
    form.photos = []
    const { container } = render(<GalleryPhotoArranger />)
    const files = ['a.jpg', 'b.jpg'].map((name) => new File(['x'], name, { type: 'image/jpeg' }))
    await act(async () => { fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files } }) })

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('a.jpg: Could not start the upload.')
      expect(screen.getByRole('alert').textContent).toContain('b.jpg: Could not start the upload.')
    })
  })
})
