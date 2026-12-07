// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import type { ReactElement } from 'react'
import { AccordionBlock } from './AccordionBlock'
import { config } from './puck.config'

const items = [
  { title: 'First question', body: 'First answer' },
  { title: 'Second question', body: 'Second answer' },
]

const button = (title: string) => screen.getByRole('button', { name: new RegExp(title) })
const panel = (title: string) => document.getElementById(button(title).getAttribute('aria-controls')!)!

describe('a visitor opening the questions', () => {
  it('opens one answer at a time, and says which is open', () => {
    render(<AccordionBlock items={items} />)
    expect(button('First')).toHaveAttribute('aria-expanded', 'true')

    fireEvent.click(button('Second'))
    expect(button('Second')).toHaveAttribute('aria-expanded', 'true')
    expect(button('First')).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(button('Second'))
    expect(button('Second')).toHaveAttribute('aria-expanded', 'false')
  })

  // The shut answers stay in the page so they can ease open.
  it('keeps a shut answer away from the keyboard and screen readers', () => {
    render(<AccordionBlock items={items} />)
    expect(panel('Second').style.visibility).toBe('hidden')

    fireEvent.click(button('Second'))
    expect(panel('Second').style.visibility).toBe('inherit')
    expect(panel('First').style.visibility).toBe('hidden')
  })
})

describe('a "things we have in common" quiz she has answered', () => {
  it('shows every answer without a click, and marks the choice she picked', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const accordion = config.components.Accordion as any
    const quiz = [
      { title: 'Favorite season', body: 'a. Spring\nb. Fall', pick: 2 },
      { title: 'Coffee order', body: 'White mocha' },
    ]
    render(accordion.render({ ...accordion.defaultProps, layout: 'quiz', items: quiz, puck: {} }) as ReactElement)

    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('White mocha')).toBeVisible()
    expect(screen.getAllByRole('listitem').map((choice) => choice.textContent)).toEqual(['a. Spring', 'b. Fall (my answer)'])
  })
})
