// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { InlineEditableTitle } from './InlineEditableTitle'

function retitle(value: string, finish: (input: HTMLElement) => void) {
  const onCommit = vi.fn()
  render(<InlineEditableTitle value="My Post" onCommit={onCommit} />)
  fireEvent.click(screen.getByRole('button', { name: 'My Post' }))
  const input = screen.getByRole('textbox', { name: 'Post title' })
  fireEvent.change(input, { target: { value } })
  finish(input)
  cleanup()
  return onCommit.mock.calls
}

const enter = (input: HTMLElement) => fireEvent.keyDown(input, { key: 'Enter' })
const escape = (input: HTMLElement) => fireEvent.keyDown(input, { key: 'Escape' })

describe('typing a post title', () => {
  it('saves it on Enter, or on clicking away', () => {
    expect(retitle('New Title', enter)).toEqual([['New Title']])
    expect(retitle('New Title', (input) => fireEvent.blur(input))).toEqual([['New Title']])
  })

  it('saves nothing for an empty title, or one she backed out of with Escape', () => {
    expect(retitle('   ', (input) => fireEvent.blur(input))).toEqual([])
    expect(retitle('Discarded', escape)).toEqual([])
  })
})
