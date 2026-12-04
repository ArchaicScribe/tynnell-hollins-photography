// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { CategoryPicker } from './CategoryPicker'

describe('choosing a post category', () => {
  // The database accepts only the stored value, not the words on screen.
  it('hands back the stored value for the one picked', () => {
    const onChange = vi.fn()
    render(<CategoryPicker value={null} onChange={onChange} />)

    fireEvent.click(screen.getByRole('button'))
    fireEvent.click(screen.getByRole('option', { name: 'Client Education' }))

    expect(onChange).toHaveBeenCalledWith('client-education')
  })
})
