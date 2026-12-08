// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'

vi.mock('next/link', () => ({
  default: ({ children, href, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} {...rest}>{children}</a>,
}))

import { SiteEditorClient } from '@/app/builder/SiteEditorClient'
import { DEFAULT_THEME } from '@/app/lib/siteTheme'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the website editor', () => {
  // An expired sign-in used to empty the page list without a word.
  it('keeps the page list and says why when it cannot be read again', async () => {
    const told = vi.fn()
    vi.stubGlobal('alert', told)
    vi.stubGlobal('confirm', () => true)
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) =>
      new Response('{}', { status: init?.method === 'DELETE' ? 200 : 401 })))
    render(<SiteEditorClient initialTheme={DEFAULT_THEME} initialPages={[{ id: 1, title: 'My own page', slug: 'own', published: true }]} />)

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /options for My own page/i }))
    })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Delete/ })) })
    await act(async () => { await new Promise((done) => setTimeout(done, 20)) })

    expect(told).toHaveBeenCalledWith('You have been signed out. Sign in again, then reload this page.')
    expect(screen.getByText('My own page')).toBeTruthy()
  })
})

describe('the website editor page list', () => {
  // The address is left alone, so links people already have keep working.
  it('renames a page without changing its address', async () => {
    const sent = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ docs: [] }), { status: 200 }))
    vi.stubGlobal('fetch', sent)
    vi.stubGlobal('prompt', () => '  Common questions ')
    render(<SiteEditorClient initialTheme={DEFAULT_THEME} initialPages={[{ id: 9, title: 'Questions', slug: 'faq', published: true }]} />)

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /options for Questions/i })) })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Rename' })) })

    const patch = sent.mock.calls.find(([, init]) => init?.method === 'PATCH')
    expect(patch?.[0]).toBe('/api/pages/9')
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ title: 'Common questions' })
  })

  // Visitors would get the old built-in page, since only a live page is shown at the address.
  it('does not offer to put a page that is not live in place of a real one', async () => {
    render(<SiteEditorClient initialTheme={DEFAULT_THEME} initialPages={[{ id: 8, title: 'Half written', slug: 'draft', published: false }]} />)

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /options for Half written/i })) })

    expect(screen.queryByRole('button', { name: /Replace \/about/ })).toBeNull()
  })

  it('takes a published page offline once she confirms', async () => {
    const sent = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ docs: [] }), { status: 200 }))
    vi.stubGlobal('fetch', sent)
    vi.stubGlobal('confirm', () => true)
    render(<SiteEditorClient initialTheme={DEFAULT_THEME} initialPages={[{ id: 7, title: 'Questions', slug: 'faq', published: true }]} />)

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /options for Questions/i })) })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Take offline' })) })

    const patch = sent.mock.calls.find(([, init]) => init?.method === 'PATCH')
    expect(patch?.[0]).toBe('/api/pages/7')
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ published: false })
  })

  // "Add to menu" used to take the page off the only list that can open it.
  it('keeps a page that is in the site menu, and says it is there', () => {
    render(<SiteEditorClient initialTheme={DEFAULT_THEME} initialPages={[{ id: 1, title: 'Questions', slug: 'faq', published: true, showInNav: true }]} />)

    expect(screen.getByText('Questions')).toBeTruthy()
    expect(screen.getByText('In menu')).toBeTruthy()
  })

})
