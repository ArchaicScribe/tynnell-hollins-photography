import { describe, it, expect, vi, beforeEach } from 'vitest'

const findGlobalMock = vi.fn()

vi.mock('payload', () => ({
  getPayload: vi.fn().mockResolvedValue({ findGlobal: (...a: unknown[]) => findGlobalMock(...a) }),
}))
vi.mock('@payload-config', () => ({ default: {} }))
// Signed in; test/studioAccess.test.ts covers the refusal.
vi.mock('@/app/lib/builderAuth', () => ({ requireBuilderUser: async () => ({ payload: {} }) }))

import { GET } from './route'

describe('GET /api/public-freebie-ready', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    findGlobalMock.mockResolvedValue({ freebieUrl: '' })
  })

  it('is ready only when a safe link is set', async () => {
    for (const [freebieUrl, ready] of [['https://example.com/guide.pdf', true], ['', false], ['   ', false], [undefined, false], ['javascript:alert(1)', false]] as const) {
      findGlobalMock.mockResolvedValue({ freebieUrl })
      expect.soft(await (await GET()).json(), String(freebieUrl)).toEqual({ ready })
    }
  })

  it('reports not ready, with status 200, when reading the settings throws', async () => {
    findGlobalMock.mockRejectedValue(new Error('db down'))

    const res = await GET()

    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ready: false })
  })

  it('never includes the link in the response body', async () => {
    findGlobalMock.mockResolvedValue({ freebieUrl: 'https://example.com/secret-guide.pdf' })

    expect(JSON.stringify(await (await GET()).json())).not.toContain('secret-guide')
  })
})
