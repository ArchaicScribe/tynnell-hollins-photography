// @vitest-environment jsdom
// The two full-screen photo viewers visitors use: the album and the portfolio grid.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import CategoryPhotoGrid from './_components/CategoryPhotoGrid'
import { GalleryViewer } from './[slug]/GalleryViewer'

vi.mock('@/app/components/ProtectedImage/ProtectedImage', () => ({
  // eslint-disable-next-line @next/next/no-img-element, @typescript-eslint/no-unused-vars
  ProtectedImage: ({ fill, alt, ...rest }: React.ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean }) => <img alt={alt} {...rest} />,
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const numbers = (count: number) => Array.from({ length: count }, (_, i) => i + 1)
const viewers = {
  'portfolio grid': (count: number) => {
    render(<CategoryPhotoGrid photos={numbers(count).map((n) => ({ id: String(n), imageUrl: `/${n}.jpg`, fullUrl: `/${n}-full.jpg` }))} />)
    fireEvent.click(screen.getAllByRole('button', { name: /^View photo/ })[0])
  },
  album: (count: number) => {
    render(<GalleryViewer taped={false} photos={numbers(count).map((n) => ({ id: n, thumbUrl: `/${n}.jpg`, fullUrl: `/${n}-full.jpg`, alt: null, caption: null }))} />)
    fireEvent.click(screen.getAllByRole('button', { name: /^Open photo/ })[0])
  },
}
const dialog = () => screen.getByRole('dialog')
const shown = () => dialog().querySelector('img')!
const swipe = (fingers: number) => {
  const first = { clientX: 300 }
  fireEvent.touchStart(dialog(), { touches: [first] })
  if (fingers === 2) fireEvent.touchStart(dialog(), { touches: [first, { clientX: 100 }] })
  fireEvent.touchEnd(dialog(), { changedTouches: [{ clientX: 100 }] })
}

describe.each(Object.entries(viewers))('%s viewer', (_name, open) => {
  it('says so when a photo cannot be loaded', () => {
    open(2)
    fireEvent.error(shown())

    expect(screen.getByRole('alert').textContent).toMatch(/could not be loaded/i)
    expect(screen.queryByLabelText('Loading image')).toBeNull()
  })

  it('changes photo on a one-finger swipe, but not while pinching or zoomed in', () => {
    open(2)
    swipe(2)
    expect(shown().getAttribute('src')).toBe('/1-full.jpg')

    // Once zoomed in, one finger moves around the photo.
    vi.stubGlobal('visualViewport', { scale: 2 })
    swipe(1)
    expect(shown().getAttribute('src')).toBe('/1-full.jpg')

    vi.stubGlobal('visualViewport', { scale: 1 })
    swipe(1)
    expect(shown().getAttribute('src')).toBe('/2-full.jpg')
  })
})

describe('portfolio grid viewer', () => {
  it('keeps a single photo showing when an arrow key is pressed', () => {
    viewers['portfolio grid'](1)
    fireEvent.load(shown())
    fireEvent.keyDown(window, { key: 'ArrowRight' })

    expect(screen.queryByLabelText('Loading image')).toBeNull()
    expect(shown().style.opacity).toBe('1')
  })

  it('keeps the Tab key inside the open viewer', () => {
    viewers['portfolio grid'](2)
    const close = screen.getByRole('button', { name: 'Close lightbox' })
    close.focus()
    fireEvent.keyDown(window, { key: 'Tab' })

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Previous photo' }))
  })
})
