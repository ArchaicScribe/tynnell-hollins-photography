// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup, within } from '@testing-library/react'

// What the client sees in her studio: nothing that looks clickable and does nothing.

vi.mock('next/link', () => ({
  default: ({ children, href, ...rest }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} {...rest}>{children}</a>,
}))

const found = {
  galleries: [{ id: 1, title: 'Album', slug: 'album', status: 'published', photos: [], coverPhoto: { url: '/full.jpg', sizes: { thumbnail: { url: '/small.jpg' } } } }],
  photos: [{ id: 2, filename: 'a.jpg', url: '/a-full.jpg', sizes: { thumbnail: { url: '/a-small.jpg' } }, updatedAt: '2026-12-01' }],
}
vi.mock('payload', () => ({
  getPayload: async () => ({
    auth: async () => ({ user: { email: 'sam@example.com', role: 'admin' } }),
    find: async ({ collection }: { collection: 'galleries' | 'photos' }) => ({ docs: found[collection] }),
  }),
}))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('next/headers', () => ({ headers: async () => new Headers() }))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))

const { default: StudioPage } = await import('./page')
const { StudioClient } = await import('./StudioClient')
const { StudioManagerClient } = await import('@/app/studio-manager/StudioManagerClient')
const { DesignClient } = await import('@/app/design/DesignClient')
const { SiteEditorClient } = await import('@/app/builder/SiteEditorClient')
const { DEFAULT_THEME } = await import('@/app/lib/siteTheme')

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const UNBUILT = ['contacts', 'inbox', 'documents', 'templates', 'invoices', 'contracts', 'questionnaires', 'quotes', 'payments']
const linksToUnbuilt = (c: HTMLElement) =>
  [...c.querySelectorAll('a')].map((a) => a.getAttribute('href') ?? '').filter((href) => UNBUILT.some((name) => href.startsWith(`/studio-manager/${name}`)))

describe('the studio dashboard', () => {
  it('has no buttons that do nothing and no links that bounce back', () => {
    const { container } = render(<StudioClient userName="Sam" userRole="admin" galleries={[]} photos={[]} />)

    expect(screen.queryByRole('button', { name: 'Notifications' })).toBeNull()
    expect(screen.queryByRole('button', { name: /Dashboard/ })).toBeNull()
    expect(linksToUnbuilt(container)).toEqual([])
    expect(screen.getByText('Contacts (soon)')).toBeTruthy()
  })

  // Eight full-size photos made the first screen slow to appear.
  it('shows small copies of recent photos and covers', async () => {
    render(await StudioPage())

    const sources = [...document.querySelectorAll('img')].map((img) => img.getAttribute('src'))
    expect(sources).toEqual(expect.arrayContaining(['/small.jpg', '/a-small.jpg']))
    expect(sources).not.toContain('/a-full.jpg')
  })
})

describe('the studio manager', () => {
  it('marks what is not built yet as coming soon instead of linking it', () => {
    const { container } = render(<StudioManagerClient name="Sam" userName="sam@example.com" revenue={{ months: [{ label: 'Dec 2026', amount: 0 }], problem: null }} />)

    expect(screen.queryByRole('button', { name: 'Notifications' })).toBeNull()
    expect(linksToUnbuilt(container)).toEqual([])
    const inbox = screen.getByText('Inbox').closest('[aria-disabled="true"]') as HTMLElement
    expect(within(inbox).getByText('Soon')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Projects/ })).toBeTruthy()
  })
})

describe('design settings', () => {
  it('names each colour and font control for screen readers', async () => {
    render(<DesignClient initialTheme={DEFAULT_THEME} />)
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Colors/ })) })
    expect(screen.getByRole('textbox', { name: 'Background color' })).toBeTruthy()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Fonts/ })) })
    expect(screen.getByRole('combobox', { name: 'Heading font' })).toBeTruthy()
  })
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
  // "Add to menu" used to take the page off the only list that can open it.
  it('keeps a page that is in the site menu, and says it is there', () => {
    render(<SiteEditorClient initialTheme={DEFAULT_THEME} initialPages={[{ id: 1, title: 'Questions', slug: 'faq', published: true, showInNav: true }]} />)

    expect(screen.getByText('Questions')).toBeTruthy()
    expect(screen.getByText('In menu')).toBeTruthy()
  })

  it('says when a new title is already taken, without sending it', async () => {
    const sent = vi.fn(async () => new Response('{}', { status: 400 }))
    vi.stubGlobal('fetch', sent)
    render(<SiteEditorClient initialTheme={DEFAULT_THEME} initialPages={[{ id: 1, title: 'Questions', slug: 'faq', published: true }]} />)

    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /new custom page|add page|new page/i })) })
    fireEvent.change(screen.getByRole('textbox', { name: 'Page title' }), { target: { value: 'FAQ' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Create page' })) })

    expect(screen.getByRole('alert').textContent).toBe('"FAQ" is already used by another page. Choose a different title.')
    expect(sent).not.toHaveBeenCalled()
  })
})
