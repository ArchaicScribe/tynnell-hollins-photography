// @vitest-environment jsdom
// What a client sees and can do in a gallery with a download limit.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { GalleryViewer, type LightboxPhoto } from './GalleryViewer'

const photos: LightboxPhoto[] = [1, 2, 3].map(id => ({
  id, thumbUrl: `https://media.example/${id}-card.jpg`, fullUrl: `https://media.example/${id}-hero.jpg`, alt: null, caption: null,
}))

const fetchMock = vi.fn()
const asked = () => fetchMock.mock.calls.map(call => String(call[0]))

const open = (used: number[]) => render(
  <GalleryViewer
    photos={photos}
    taped={false}
    downloads={{ slug: 'smith', limit: 2, used, studioEmail: 'studio@example.com', filenames: { 1: 'a.jpg', 2: 'b.jpg', 3: 'c.jpg' } }}
  />,
)
const button = (position: number) => screen.getByRole('button', { name: new RegExp(`^download photo ${position}\\b`, 'i') })

beforeEach(() => {
  fetchMock.mockReset().mockImplementation(async () => new Response('jpeg-bytes'))
  vi.stubGlobal('fetch', fetchMock)
  URL.createObjectURL = vi.fn(() => 'blob:photo')
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('a gallery with downloads and no limit', () => {
  it('lets a client save a single photo, with nothing to count', async () => {
    const user = userEvent.setup()
    render(<GalleryViewer photos={photos} taped={false} downloads={{ slug: 'smith', limit: null, used: [], studioEmail: '', filenames: { 2: 'b.jpg' } }} />)

    await user.click(button(2))

    await waitFor(() => expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled())
    expect(asked()).toEqual(['/api/photos/2/download?gallery=smith'])
    expect(screen.queryByText(/downloads used/i)).not.toBeInTheDocument()
  })
})

describe('a gallery with a download limit', () => {
  it('counts a download, and after the last one points the client to the studio', async () => {
    const user = userEvent.setup()
    open([1])
    expect(screen.getByText('1 of 2 downloads used')).toBeInTheDocument()

    await user.click(button(2))

    await screen.findByText('2 of 2 downloads used')
    expect(screen.getByRole('link', { name: 'studio@example.com' })).toHaveAttribute('href', 'mailto:studio@example.com')
    await user.click(button(3))
    expect(asked()).toEqual(['/api/photos/2/download?gallery=smith'])
  })

  it('still lets a photo already downloaded be saved when none are left', async () => {
    const user = userEvent.setup()
    open([1, 2])

    await user.click(button(1))

    await waitFor(() => expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled())
    expect(asked()).toEqual(['/api/photos/1/download?gallery=smith'])
  })

  it('says none are left when they were used on another device', async () => {
    const user = userEvent.setup()
    fetchMock.mockResolvedValue(new Response('Download limit reached', { status: 403 }))
    open([])

    await user.click(button(1))

    await screen.findByText('2 of 2 downloads used')
    expect(HTMLAnchorElement.prototype.click).not.toHaveBeenCalled()
  })

  // The server has counted it by then, so the page must too, and trying it again is free.
  it('lets a download that broke off part way be tried again, even when it was the last one', async () => {
    const user = userEvent.setup()
    const broken = new ReadableStream({ start: controller => controller.error(new Error('connection lost')) })
    fetchMock.mockResolvedValueOnce(new Response(broken))
    open([1])

    await user.click(button(2))
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be downloaded/i)
    expect(screen.getByText('2 of 2 downloads used')).toBeInTheDocument()
    await user.click(button(2))

    await waitFor(() => expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1))
  })

  // This page cannot know which photos the other device saved, so it asks the server.
  it('still asks for another photo after hearing that none are left', async () => {
    const user = userEvent.setup()
    fetchMock.mockResolvedValueOnce(new Response('Download limit reached', { status: 403 }))
    open([])

    await user.click(button(1))
    await screen.findByText('2 of 2 downloads used')
    await user.click(button(2))

    await waitFor(() => expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled())
  })

  // The count above the grid may be far off screen.
  it('says why when a photo can no longer be downloaded is tapped', async () => {
    const user = userEvent.setup()
    open([1, 2])

    await user.click(button(3))

    expect(screen.getByRole('alert')).toHaveTextContent(/used your 2 downloads/i)
  })

  it('does not count a download that failed', async () => {
    const user = userEvent.setup()
    fetchMock.mockResolvedValue(new Response('Failed to fetch photo', { status: 502 }))
    open([])

    await user.click(button(1))

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be downloaded/i)
    expect(screen.getByText('0 of 2 downloads used')).toBeInTheDocument()
  })

  // The full-screen view covers the bar above the grid, so it has to say these things itself.
  it('tells someone looking at one photo why it did not download', async () => {
    const user = userEvent.setup()
    fetchMock.mockResolvedValue(new Response('Failed to fetch photo', { status: 502 }))
    open([])
    await user.click(screen.getByRole('button', { name: 'Open photo 1' }))
    const view = within(screen.getByRole('dialog'))

    await user.click(view.getByRole('button', { name: /^download photo 1\b/i }))

    expect(await view.findByRole('alert')).toHaveTextContent(/could not be downloaded/i)
  })

  it('points to the studio from a photo that can no longer be downloaded', async () => {
    const user = userEvent.setup()
    open([1, 2])
    await user.click(screen.getByRole('button', { name: 'Open photo 3' }))

    expect(within(screen.getByRole('dialog')).getByRole('link', { name: 'studio@example.com' })).toBeInTheDocument()
  })

  it('says a download is under way until it arrives', async () => {
    const user = userEvent.setup()
    fetchMock.mockReturnValue(new Promise(() => {}))
    open([])

    await user.click(button(1))

    expect(screen.getByText(/downloading/i)).toBeInTheDocument()
  })

  it("does not count a studio user's own download", async () => {
    const user = userEvent.setup()
    fetchMock.mockResolvedValue(new Response('jpeg-bytes', { headers: { 'x-download-counted': 'no' } }))
    open([])

    await user.click(button(1))

    await waitFor(() => expect(HTMLAnchorElement.prototype.click).toHaveBeenCalled())
    expect(screen.getByText('0 of 2 downloads used')).toBeInTheDocument()
  })
})
