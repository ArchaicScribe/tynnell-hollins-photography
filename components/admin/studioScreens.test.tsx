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

import { PhotoPickerField } from './PhotoPickerField'
import { PhotoGridView } from './PhotoGridView'
import { ServicesGridView } from './ServicesGridView'
import { UsersGridView } from './UsersGridView'
import { GalleryPhotoArranger } from './GalleryPhotoArranger'
import { GalleryViewOnSiteButton } from './GalleryViewOnSiteButton'
import { PhotoViewInPortfolioButton } from './PhotoViewInPortfolioButton'
import { PhotoEditHeader } from './PhotoEditHeader'

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
const list = (docs: unknown[]) => reply(200, { docs, totalDocs: docs.length, totalPages: 1 })
const api = (answer: (url: string, init?: RequestInit) => Response | Promise<Response>) => {
  const spy = vi.fn(async (url: string, init?: RequestInit) => answer(String(url), init))
  vi.stubGlobal('fetch', spy)
  return spy
}
const click = (name: string | RegExp) => act(async () => { fireEvent.click(screen.getByRole('button', { name })) })

beforeEach(() => {
  for (const key of Object.keys(form)) delete form[key]
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('cover and hero photo picker', () => {
  // A loaded form holds the photo's number, not the photo.
  it('shows the photo already chosen on a saved gallery', async () => {
    form.coverPhoto = 12
    api((url) => (url.startsWith('/api/photos/12') ? reply(200, { id: 12, filename: 'cover.jpg', sizes: { thumbnail: { url: '/thumb.jpg' } } }) : list([])))
    render(<PhotoPickerField fieldPath="coverPhoto" label="Cover Photo" />)

    expect((await screen.findByRole('img')).getAttribute('src')).toBe('/thumb.jpg')
    expect(screen.getByText('cover.jpg')).toBeTruthy()
  })

  it('ignores an answer for a filter that is no longer chosen', async () => {
    const asked: ((response: Response) => void)[] = []
    api(() => new Promise<Response>((resolve) => asked.push(resolve)))
    render(<PhotoPickerField fieldPath="coverPhoto" label="Cover Photo" />)
    await click('Choose Cover Photo')
    await click('Weddings')
    await click('Portraits')
    const answer = (i: number, name: string) => act(async () => {
      asked[i](list([{ id: i + 1, filename: name }]))
      await new Promise((done) => setTimeout(done, 20))
    })
    await answer(2, 'portrait.jpg')
    await answer(1, 'wedding.jpg')

    expect(screen.getByRole('button', { name: 'portrait.jpg' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'wedding.jpg' })).toBeNull()
  })
})

describe('photo library', () => {
  // Windows gives HEIC files no type, so they were filtered out before anything could explain.
  it('explains why a HEIC file with no type was not uploaded', async () => {
    api(() => list([]))
    render(<PhotoGridView />)
    await act(async () => {
      fireEvent.drop(screen.getByRole('button', { name: /upload photos by dragging/i }), {
        dataTransfer: { files: [new File(['x'], 'IMG_1.HEIC', { type: '' })] },
      })
    })

    expect(await screen.findByText(/HEIC files are not supported/)).toBeTruthy()
  })

  it('does not call the library empty when nothing is featured', async () => {
    api(() => list([]))
    render(<PhotoGridView />)
    await click('Featured')

    expect(await screen.findByText('No photos match your filters.')).toBeTruthy()
  })
})

describe('services list', () => {
  it('says the sign-in has ended instead of showing no services', async () => {
    api(() => reply(401, {}))
    render(<ServicesGridView />)

    expect((await screen.findByRole('alert')).textContent).toMatch(/signed out/i)
    expect(screen.queryByText(/No services yet/)).toBeNull()
  })
})

describe('users list', () => {
  it('shows a person as soon as they are invited', async () => {
    const people = [{ id: 1, email: 'tynnell@example.com' }]
    api((url) => {
      if (url !== '/api/admin/invite-user') return list([...people])
      people.push({ id: 2, email: 'sam@example.com' })
      return reply(200, { success: true })
    })
    render(<UsersGridView />)
    await screen.findByText('tynnell@example.com')
    await click('+ Invite User')
    fireEvent.change(screen.getByLabelText(/full name/i), { target: { value: 'Sam' } })
    fireEvent.change(screen.getByLabelText(/^email$/i), { target: { value: 'sam@example.com' } })
    await click('Send Invite')

    expect(await screen.findByText('sam@example.com')).toBeTruthy()
  })
})

describe('gallery photo uploads', () => {
  it('names every file that failed', async () => {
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

describe('preview links', () => {
  it('offers no page link for a draft gallery', () => {
    Object.assign(form, { slug: 'test', title: 'Test', status: 'draft' })
    render(<GalleryViewOnSiteButton />)

    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText(/draft/i)).toBeTruthy()
  })

  it('links a published gallery on the site being used', () => {
    Object.assign(form, { slug: 'smith', title: 'Smith', status: 'published' })
    render(<GalleryViewOnSiteButton />)

    expect(screen.getByRole('link').getAttribute('href')).toBe('/portfolio/smith')
  })

  it('links the portfolio page for a photo', () => {
    form.category = 'portraits'
    render(<PhotoViewInPortfolioButton />)

    expect(screen.getByRole('link').getAttribute('href')).toBe('/portfolio')
  })

  it('links only the published galleries a photo is in', async () => {
    api((url) => url.startsWith('/api/photos')
      ? reply(200, { id: 5, filename: 'five.jpg' })
      : list([
          { title: 'Open', slug: 'open', status: 'published', photos: [{ photo: 5 }] },
          { title: 'Hidden', slug: 'hidden', status: 'draft', photos: [{ photo: 5 }] },
        ]))
    render(<PhotoEditHeader />)

    expect((await screen.findByRole('link', { name: 'View in Open' })).getAttribute('href')).toBe('/portfolio/open')
    expect(screen.queryByRole('link', { name: 'View in Hidden' })).toBeNull()
    expect(screen.getByText('Hidden')).toBeTruthy()
  })
})
