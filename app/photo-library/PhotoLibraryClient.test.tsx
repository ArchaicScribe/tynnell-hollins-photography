// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { PhotoLibraryClient } from './PhotoLibraryClient'
import type { LibraryPhoto } from './libraryPhoto'

const photo = (over: Partial<LibraryPhoto> = {}): LibraryPhoto => ({
  id: 1, filename: 'beach.jpg', url: '/beach.jpg', thumbUrl: '/beach-400x300.jpg', cardUrl: '/beach-1200x900.jpg',
  category: null, featured: false, alt: '', caption: '', createdAt: '2026-11-01T12:00:00Z', width: 4000, height: 3000, ...over,
})

type Reply = { status?: number; body?: unknown }
let replies: Record<string, Reply>
const respond = async (url: string, init?: RequestInit) => {
  const reply = replies[`${init?.method ?? 'GET'} ${url.split('?')[0]}`] ?? {}
  const status = reply.status ?? 200
  return { ok: status < 400, status, json: async () => reply.body ?? { docs: [] } }
}
const fetchMock = vi.fn(respond)
const sent = (method: string, path: string) =>
  fetchMock.mock.calls.filter(([url, init]) => url.split('?')[0] === path && (init?.method ?? 'GET') === method)
const bodyOf = (method: string, path: string) => JSON.parse(String(sent(method, path)[0][1]?.body))

beforeEach(() => {
  replies = {}
  fetchMock.mockImplementation(respond)
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('confirm', () => true)
})
afterEach(() => {
  cleanup()
  fetchMock.mockClear()
  vi.unstubAllGlobals()
})

const card = (name: string) => screen.queryByRole('button', { name: `Edit ${name}` })
const open = (name = 'beach.jpg') => fireEvent.click(card(name)!)
const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }))

describe('the photo library', () => {
  it('saves the description, caption, category and featured choice she gives a photo', async () => {
    replies['PATCH /api/photos/1'] = { body: { doc: { id: 1, filename: 'beach.jpg', alt: 'A couple walking on the beach', caption: 'Port Aransas', category: 'weddings', featured: true, createdAt: '2026-11-01T12:00:00Z' } } }
    render(<PhotoLibraryClient initialPhotos={[photo()]} />)
    open()

    type(/alt text/i, 'A couple walking on the beach')
    type(/caption/i, 'Port Aransas')
    type(/category/i, 'weddings')
    fireEvent.click(screen.getByLabelText(/feature this photo/i))
    press(/^save$/i)

    await screen.findByText('Saved')
    expect(bodyOf('PATCH', '/api/photos/1')).toEqual({ alt: 'A couple walking on the beach', caption: 'Port Aransas', category: 'weddings', featured: true })
  })

  it('shows the description the site actually kept when a cleared one is filled back in', async () => {
    replies['PATCH /api/photos/1'] = { body: { doc: { id: 1, filename: 'beach.jpg', alt: 'beach', createdAt: '2026-11-01T12:00:00Z' } } }
    render(<PhotoLibraryClient initialPhotos={[photo({ alt: 'Old words' })]} />)
    open()
    type(/alt text/i, '')
    press(/^save$/i)

    await screen.findByText('Saved')
    expect((screen.getByLabelText(/alt text/i) as HTMLTextAreaElement).value).toBe('beach')
  })

  it('keeps what she typed and says so when the save is refused', async () => {
    replies['PATCH /api/photos/1'] = { status: 403, body: { errors: [{ message: 'You are not allowed to perform this action.' }] } }
    render(<PhotoLibraryClient initialPhotos={[photo()]} />)
    open()
    type(/alt text/i, 'A couple walking')
    press(/^save$/i)

    expect((await screen.findByRole('alert')).textContent).toContain('not allowed')
    expect((screen.getByLabelText(/alt text/i) as HTMLTextAreaElement).value).toBe('A couple walking')
    expect(screen.queryByText('Saved')).toBeNull()
  })

  it('takes a deleted photo out of the library', async () => {
    render(<PhotoLibraryClient initialPhotos={[photo()]} />)
    open()
    press(/delete photo/i)

    await waitFor(() => expect(card('beach.jpg')).toBeNull())
    expect(sent('DELETE', '/api/photos/1')).toHaveLength(1)
  })

  it('says where a photo is used when it cannot be deleted, and keeps it', async () => {
    replies['DELETE /api/photos/1'] = { status: 409, body: { errors: [{ message: 'This photo is used in the page "Portraits". Take it out of there first, then delete it.' }] } }
    render(<PhotoLibraryClient initialPhotos={[photo()]} />)
    open()
    press(/delete photo/i)

    expect((await screen.findByRole('alert')).textContent).toContain('the page "Portraits"')
    expect(card('beach.jpg')).not.toBeNull()
  })

  it('stays on the photo until a delete has been answered, so the answer is not lost', async () => {
    let answer = () => {}
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') await new Promise<void>((resolve) => { answer = resolve })
      const refused = init?.method === 'DELETE'
      return { ok: !refused, status: refused ? 409 : 200, json: async () => (refused ? { errors: [{ message: 'This photo is used in the homepage slideshow.' }] } : { docs: [] }) }
    })
    render(<PhotoLibraryClient initialPhotos={[photo()]} />)
    open()
    press(/delete photo/i)
    fireEvent.keyDown(document, { key: 'Escape' })
    answer()

    expect((await screen.findByRole('alert')).textContent).toContain('homepage slideshow')
  })

  it('warns that featuring a private gallery photo shows it to everyone', async () => {
    replies['GET /api/galleries'] = { body: { docs: [{ status: 'published', isPasswordProtected: true, photos: [{ photo: 1 }] }] } }
    render(<PhotoLibraryClient initialPhotos={[photo()]} />)
    open()

    expect(await screen.findByText(/featuring it lets every visitor see it/i)).toBeTruthy()
  })

  it('shows only featured photos under Featured, and an upload from there is not given a category', async () => {
    replies['POST /api/upload-presign'] = { body: { uploadUrl: '/put', key: 'uploads/x.jpg' } }
    replies['POST /api/photos/ingest'] = { body: { id: 3 } }
    const { container } = render(
      <PhotoLibraryClient initialPhotos={[photo(), photo({ id: 2, filename: 'hero.jpg', featured: true })]} />,
    )

    press(/^featured$/i)
    expect(card('hero.jpg')).not.toBeNull()
    expect(card('beach.jpg')).toBeNull()

    const file = new File(['x'], 'new.jpg', { type: 'image/jpeg' })
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } })
    await waitFor(() => expect(sent('POST', '/api/photos/ingest')).toHaveLength(1))
    expect(bodyOf('POST', '/api/photos/ingest').category).toBeNull()
    // The upload link is only made for a stated size.
    expect(bodyOf('POST', '/api/upload-presign').size).toBe(file.size)
  })

  it('says an iPhone HEIC photo cannot be uploaded instead of doing nothing', async () => {
    const { container } = render(<PhotoLibraryClient initialPhotos={[photo()]} />)

    // Windows gives these no file type at all.
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [new File(['x'], 'IMG_1.heic', { type: '' })] } })

    expect(await screen.findByText(/IMG_1\.heic.*JPEG/i)).toBeTruthy()
  })
})
