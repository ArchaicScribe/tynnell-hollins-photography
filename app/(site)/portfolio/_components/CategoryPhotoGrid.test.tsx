// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import CategoryPhotoGrid, { type CategoryPhoto } from './CategoryPhotoGrid'

vi.mock('@/app/components/ProtectedImage/ProtectedImage', () => ({
  // eslint-disable-next-line @next/next/no-img-element
  ProtectedImage: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}))

// Photos still carry the description filled in from their file name until someone writes one.

const photo = (over: Partial<CategoryPhoto>): CategoryPhoto => ({ id: '1', imageUrl: '/a.jpg', fullUrl: '/a-full.jpg', ...over })

describe('CategoryPhotoGrid photo descriptions', () => {
  it('does not read a camera file name out as the description', () => {
    const { container } = render(<CategoryPhotoGrid photos={[photo({ alt: 'DSC04806', title: 'DSC04806' })]} />)

    expect(container.querySelector('img')!.getAttribute('alt')).toBe('')
    expect(container.querySelector('[aria-label^="View photo"]')!.getAttribute('aria-label')).toBe('View photo')
    cleanup()
  })

  it('uses a real description', () => {
    const { container } = render(<CategoryPhotoGrid photos={[photo({ alt: 'Bride laughing at her first dance' })]} />)

    expect(container.querySelector('img')!.getAttribute('alt')).toBe('Bride laughing at her first dance')
    expect(container.querySelector('[aria-label^="View photo"]')!.getAttribute('aria-label')).toBe('View photo: Bride laughing at her first dance')
    cleanup()
  })

  it('falls back to a readable title when the description is only a file name', () => {
    const { container } = render(<CategoryPhotoGrid photos={[photo({ alt: 'IMG 8425', title: 'Smith wedding first dance' })]} />)

    expect(container.querySelector('img')!.getAttribute('alt')).toBe('Smith wedding first dance')
    cleanup()
  })
})
