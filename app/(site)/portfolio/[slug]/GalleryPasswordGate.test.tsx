// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
vi.mock('next/link', () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }))

const { GalleryPasswordGate } = await import('./GalleryPasswordGate')

afterEach(() => {
  cleanup()
  refresh.mockReset()
  vi.unstubAllGlobals()
})

async function submit(status: number) {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: status === 200, status })))
  render(<GalleryPasswordGate slug="album" />)
  fireEvent.change(document.querySelector('input')!, { target: { value: 'the-right-one' } })
  fireEvent.submit(document.querySelector('form')!)
}

// The field's pale border and background vanished into the light page.
describe('the password field', () => {
  it('has a border that follows the theme, and keeps its focus outline', () => {
    render(<GalleryPasswordGate slug="album" />)
    const input = screen.getByLabelText('Album password')

    expect(input.getAttribute('style')).toContain('border: 1px solid var(--color-detail')
    expect(input.style.outline).toBe('')
  })
})

// A right password must not be called wrong because the site could not check it.
describe('entering an album password', () => {
  it('says it is incorrect when it is', async () => {
    await submit(401)

    expect(await screen.findByText(/incorrect password/i)).toBeTruthy()
  })

  it.each([[429, /too many attempts/i], [503, /try again in a moment/i]])('says what happened on a %i', async (status, words) => {
    await submit(status)

    expect(await screen.findByText(words)).toBeTruthy()
    expect(screen.queryByText(/incorrect password/i)).toBeNull()
  })
})
