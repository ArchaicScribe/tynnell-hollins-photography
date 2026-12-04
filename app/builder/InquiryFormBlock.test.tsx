// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { ReactElement } from 'react'

vi.mock('@/app/(site)/contact/InquiryForm', () => ({
  default: (p: { kind: string; minDate?: string; maxDate?: string }) => (
    <div data-testid="inquiry-form" data-kind={p.kind} data-min={p.minDate} data-max={p.maxDate} />
  ),
}))

const { config } = await import('./puck.config')

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const components = config.components as Record<string, any>
const block = components.InquiryForm

describe('Inquiry Form block', () => {
  it('gives the form its kind and the dates that can be booked', () => {
    render(block.render({ ...block.defaultProps, kind: 'portrait', resolvedMinDate: '2027-01-01', resolvedMaxDate: '2028-01-01', puck: {} }) as ReactElement)

    const form = screen.getByTestId('inquiry-form')
    expect(form).toHaveAttribute('data-kind', 'portrait')
    expect(form).toHaveAttribute('data-min', '2027-01-01')
    expect(form).toHaveAttribute('data-max', '2028-01-01')
  })
})
