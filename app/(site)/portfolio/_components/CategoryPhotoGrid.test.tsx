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
  it('reads a real description or title to a screen reader, never a camera file name', () => {
    const cases: [Partial<CategoryPhoto>, string][] = [
      [{ alt: 'Bride laughing at her first dance' }, 'Bride laughing at her first dance'],
      [{ alt: 'IMG 8425', title: 'Smith wedding first dance' }, 'Smith wedding first dance'],
      [{ alt: 'DSC04806', title: 'DSC04806' }, ''],
    ]
    for (const [words, read] of cases) {
      const { container } = render(<CategoryPhotoGrid photos={[photo(words)]} />)

      expect.soft(container.querySelector('img')!.getAttribute('alt'), String(words.alt)).toBe(read)
      expect.soft(container.querySelector('[aria-label^="View photo"]')!.getAttribute('aria-label'), String(words.alt))
        .toBe(read ? `View photo: ${read}` : 'View photo')
      cleanup()
    }
  })
})
