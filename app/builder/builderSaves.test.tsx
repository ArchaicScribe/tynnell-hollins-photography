// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'

const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

import { saveRequest, publishAllPages } from './saveRequest'
import { DeletePageButton } from './DeletePageButton'
import { DuplicatePageButton } from './DuplicatePageButton'
import { PagePlacementToggles } from './PagePlacementToggles'
import { PageTitleEditor } from './PageTitleEditor'
import { ReorderButtons } from './ReorderButtons'

// These saves ignored the server's answer, so a failure (an expired sign-in, for one) looked
// exactly like success.
const reply = (status: number, body: unknown = {}) => ({ ok: status < 400, status, json: async () => body })
const fetchMock = vi.fn()
const alertMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('alert', alertMock)
  fetchMock.mockReset()
  alertMock.mockReset()
  refresh.mockReset()
})
afterEach(() => vi.unstubAllGlobals())

describe('saveRequest', () => {
  it('returns nothing when the save worked', async () => {
    fetchMock.mockResolvedValue(reply(200))

    expect(await saveRequest('/api/x', { method: 'POST' })).toBeNull()
  })

  it('says to sign in again when the sign-in has expired', async () => {
    fetchMock.mockResolvedValue(reply(401, { error: 'Unauthorized' }))

    expect(await saveRequest('/api/x', { method: 'POST' })).toBe('You have been signed out. Sign in again, then retry.')
  })

  it.each([
    [{ error: 'Page not found' }],
    [{ errors: [{ message: 'Page not found' }] }],
  ])('passes on what the server said (%o)', async (body) => {
    fetchMock.mockResolvedValue(reply(404, body))

    expect(await saveRequest('/api/x', { method: 'POST' })).toBe('Page not found')
  })

  it('reports a connection failure', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'))

    expect(await saveRequest('/api/x', { method: 'POST' })).toBe('Could not reach the server. Check your connection and try again.')
  })
})

describe('builder page actions that fail', () => {
  beforeEach(() => fetchMock.mockResolvedValue(reply(500, { error: 'Failed to update page' })))
  const told = () => waitFor(() => expect(alertMock).toHaveBeenCalledWith('Failed to update page'))

  it('delete', async () => {
    render(<DeletePageButton id={1} />)
    fireEvent.click(screen.getByRole('button', { name: /delete/i }))
    fireEvent.click(screen.getByRole('button', { name: /confirm|yes|delete/i }))
    await told()
  })

  it('duplicate', async () => {
    render(<DuplicatePageButton id={1} />)
    fireEvent.click(screen.getByRole('button'))
    await told()
  })

  it('menu and home toggles', async () => {
    render(<PagePlacementToggles id={1} showInNav={false} isHomepage={false} published />)
    fireEvent.click(screen.getAllByRole('button')[0])
    await told()
  })

  it('reorder', async () => {
    render(<ReorderButtons id={1} isFirst={false} isLast={false} />)
    fireEvent.click(screen.getAllByRole('button')[0])
    await told()
  })

  it('rename, which stays open with the typed name', async () => {
    render(<PageTitleEditor id={1} title="Old" />)
    fireEvent.click(screen.getAllByRole('button')[0] ?? screen.getByText('Old'))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'New name' } })
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' })
    await told()
    expect(screen.getByRole('textbox')).toHaveValue('New name')
  })
})

describe('publishAllPages', () => {
  const pages = [
    { id: 1, title: 'Home', published: true, draftContent: { content: [] } },
    { id: 2, title: 'About', published: false },
    { id: 3, title: 'Contact', published: true },
  ]
  const listThen = (patch: (url: string) => ReturnType<typeof reply>) =>
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => (init?.method === 'PATCH' ? patch(url) : reply(200, { docs: pages })))

  it('publishes drafts and unpublished pages, and says nothing when all worked', async () => {
    listThen(() => reply(200))

    expect(await publishAllPages()).toBeNull()
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH').map(([url]) => url)).toEqual(['/api/pages/1', '/api/pages/2'])
  })

  it('names the pages that were not published', async () => {
    listThen((url) => (url.endsWith('/2') ? reply(500, { error: 'No' }) : reply(200)))

    expect(await publishAllPages()).toBe('Not published: About. No')
  })

  it('reports it when the page list cannot be read', async () => {
    fetchMock.mockResolvedValue(reply(401))

    expect(await publishAllPages()).toBe('You have been signed out. Sign in again, then retry.')
  })
})
