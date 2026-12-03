// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

import { saveRequest, publishAllPages } from './saveRequest'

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

describe('publishAllPages, asking first', () => {
  const pages = [
    { id: 1, title: 'Home', published: true, draftContent: { content: [] } },
    { id: 2, title: 'Half written', published: false },
    { id: 3, title: 'Contact', published: true },
  ]
  const patched = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH')
  beforeEach(() => {
    fetchMock.mockImplementation(async (_url: string, init?: RequestInit) => reply(200, init?.method === 'PATCH' ? {} : { docs: pages }))
  })

  // One click used to put every unfinished page live.
  it('names what would go live and publishes nothing when the answer is no', async () => {
    const approve = vi.fn(() => false)

    expect(await publishAllPages(approve)).toBeNull()
    expect(approve).toHaveBeenCalledWith(['Home (saved changes)', 'Half written (not live yet)'])
    expect(patched()).toEqual([])
  })

  it('does not ask when there is nothing to publish', async () => {
    fetchMock.mockImplementation(async () => reply(200, { docs: [pages[2]] }))
    const approve = vi.fn(() => true)

    await publishAllPages(approve)

    expect(approve).not.toHaveBeenCalled()
  })
})
