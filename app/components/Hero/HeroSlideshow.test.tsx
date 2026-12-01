// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { HeroSlideshow } from './HeroSlideshow'

describe('the home hero photo', () => {
  // The library's file names have spaces, which an unquoted CSS url() cannot hold.
  it('shows when the file name has spaces and brackets', () => {
    render(<HeroSlideshow slides={[{ id: '1', imageUrl: 'https://media.example/RAW - 8 of 19 (1).jpg', alt: 'A couple' }]} />)

    expect(screen.getByRole('img', { name: 'A couple' }).style.backgroundImage).toContain('RAW - 8 of 19 (1).jpg')
  })
})
