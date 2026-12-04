// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, within, fireEvent } from '@testing-library/react'

vi.mock('next/navigation', () => ({ usePathname: () => '/' }))

import MobileMenu from './MobileMenu'
import { navLinks } from '@/app/constants/nav'

const cards = [
  { title: 'The wedding experience', linkLabel: 'Get the details', href: '/services', imageUrl: '' },
  { title: 'The portrait experience', linkLabel: 'See sessions', href: '/portfolio/portraits', imageUrl: '' },
]

const menu = () => document.getElementById('mobile-menu') as HTMLElement

describe('the full-screen menu', () => {
  it('offers the way to an inquiry and the "Work with me" cards, and closes on the way there', () => {
    const onClose = vi.fn()
    render(<MobileMenu isOpen onClose={onClose} links={navLinks} cards={cards} />)

    const workWithMe = within(menu()).getByRole('region', { name: 'Work with me' })
    expect(within(workWithMe).getByRole('link', { name: /The wedding experience/ })).toHaveAttribute('href', '/services')
    expect(within(workWithMe).getByRole('link', { name: /The portrait experience/ })).toHaveAttribute('href', '/portfolio/portraits')
    // A screen reader hears the page's name, not the number drawn beside it.
    expect(within(menu()).getByRole('link', { name: 'Home' })).toBeInTheDocument()

    const button = within(within(menu()).getByRole('navigation')).getByRole('link', { name: 'Work with me' })
    expect(button).toHaveAttribute('href', '/contact')
    fireEvent.click(button)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('still has the way to an inquiry, and no empty card section, when there are no cards', () => {
    render(<MobileMenu isOpen onClose={() => {}} links={navLinks} />)

    expect(within(menu()).getByRole('link', { name: 'Work with me' })).toHaveAttribute('href', '/contact')
    expect(within(menu()).queryByRole('region', { name: 'Work with me' })).not.toBeInTheDocument()
  })

  it('never renders a card whose link is not a site page or https', () => {
    render(<MobileMenu isOpen onClose={() => {}} links={navLinks} cards={[{ ...cards[0], href: 'javascript:alert(1)' }]} />)

    expect(within(menu()).queryByRole('link', { name: /The wedding experience/ })).not.toBeInTheDocument()
  })

  // Otherwise a keyboard user tabs through links they cannot see.
  it('keeps every link out of the tab order while closed', () => {
    render(<MobileMenu isOpen={false} onClose={() => {}} links={navLinks} cards={cards} />)

    for (const link of menu().querySelectorAll('a')) {
      expect.soft(link.getAttribute('tabindex'), link.textContent ?? '').toBe('-1')
    }
  })

  // The close button lives in the Navbar, outside the dialog. Tab once never reached it.
  it('takes Tab round the menu and its close button, both ways', () => {
    render(
      <>
        <button type="button" aria-controls="mobile-menu" aria-expanded="true">Close menu</button>
        <MobileMenu isOpen onClose={() => {}} links={navLinks} cards={cards} />
      </>,
    )
    const toggle = document.querySelector('[aria-controls="mobile-menu"]') as HTMLElement
    const inside = Array.from(menu().querySelectorAll<HTMLElement>('a, button'))
    const first = inside[0]
    const last = inside[inside.length - 1]
    const tab = (from: HTMLElement, shiftKey = false) => {
      from.focus()
      fireEvent.keyDown(document, { key: 'Tab', shiftKey })
      return document.activeElement
    }

    expect(tab(last)).toBe(toggle)
    expect(tab(toggle)).toBe(first)
    expect(tab(first, true)).toBe(toggle)
    expect(tab(toggle, true)).toBe(last)
  })
})
