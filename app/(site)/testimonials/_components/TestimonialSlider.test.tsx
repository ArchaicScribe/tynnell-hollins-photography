// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import TestimonialSlider from './TestimonialSlider'
import type { TestimonialItem } from './TestimonialsList'

const testimonials: TestimonialItem[] = [
  { id: 1, clientName: 'Ana', quote: 'Wonderful.' },
  { id: 2, clientName: 'Ben', quote: 'So easy.' },
  { id: 3, clientName: 'Cai', quote: 'Loved it.' },
]

// A control reads "01" on screen, which means nothing to a screen reader on its own, so its
// accessible name also says whose quote it opens.
const control = (name: string) => screen.getByRole('button', { name })

describe('the testimonial slider', () => {
  it('shows the quote whose number is chosen, and marks that number', () => {
    render(<TestimonialSlider testimonials={testimonials} />)
    expect(screen.getByText(/Wonderful\./)).toBeInTheDocument()

    fireEvent.click(control('Quote 02: Ben'))

    expect(screen.getByText(/So easy\./)).toBeInTheDocument()
    expect(screen.queryByText(/Wonderful\./)).not.toBeInTheDocument()
    expect(control('Quote 02: Ben')).toHaveAttribute('aria-current', 'true')
    expect(control('Quote 01: Ana')).not.toHaveAttribute('aria-current', 'true')
  })

  it('moves with the arrow keys, wrapping round, with focus following', () => {
    render(<TestimonialSlider testimonials={testimonials} />)
    const arrow = (from: string, key: string) => fireEvent.keyDown(control(from), { key })
    control('Quote 01: Ana').focus()

    arrow('Quote 01: Ana', 'ArrowLeft')
    expect(control('Quote 03: Cai')).toHaveFocus()
    expect(screen.getByText(/Loved it\./)).toBeInTheDocument()

    arrow('Quote 03: Cai', 'ArrowRight')
    expect(control('Quote 01: Ana')).toHaveFocus()
    expect(screen.getByText(/Wonderful\./)).toBeInTheDocument()
  })
})
