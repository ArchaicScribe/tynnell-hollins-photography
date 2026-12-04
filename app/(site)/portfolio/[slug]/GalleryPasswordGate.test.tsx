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

// A right password must not be called wrong because the site could not check it.
describe('entering an album password', () => {
  it('opens the album when the password is right', async () => {
    await submit(200)

    await vi.waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(screen.queryByText(/incorrect password/i)).toBeNull()
  })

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
