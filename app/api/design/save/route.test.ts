import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'
import { SITE_DESIGN_FIELDS } from '@/test/siteDesignFields'

const updateGlobalMock = vi.fn()
const requireAdminUserMock = vi.fn()

vi.mock('@/app/lib/builderAuth', () => ({
  requireAdminUser: (...args: unknown[]) => requireAdminUserMock(...args),
}))

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

const { POST } = await import('./route')
const { r2PublicBase } = await import('@/app/lib/r2')

function makeRequest(body: unknown): Request {
  return new Request('https://tynnellhollinsphotography.com/api/design/save', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  requireAdminUserMock.mockResolvedValue({ payload: { updateGlobal: updateGlobalMock }, user: { id: 1, role: 'admin' } })
  updateGlobalMock.mockResolvedValue({})
})

describe('POST /api/design/save', () => {
  it('refuses a watermark that is not one of our own files', async () => {
    const res = await POST(makeRequest({ watermarkUrl: 'https://elsewhere.test/mark.png' }))

    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/photo library/)
    expect(updateGlobalMock).not.toHaveBeenCalled()
  })

  it('lets the watermark be removed', async () => {
    expect((await POST(makeRequest({ watermarkUrl: '' }))).status).toBe(200)
  })

  it('saves every SiteDesign field the /design editor sends', async () => {
    // The allowlist is the last link of the theme chain. A field missing
    // from it is accepted by the editor, then silently dropped on save.
    // Colours are checked, so those get a real one.
    const body = Object.fromEntries(SITE_DESIGN_FIELDS.map((f) => [f.name, /color/i.test(f.name) ? '#6F6950' : `value-${f.name}`]))
    // The watermark address is checked too: it has to be one of our own files.
    body.watermarkUrl = `${r2PublicBase()}/mark.png`

    const res = await POST(makeRequest(body))

    expect(res.status).toBe(200)
    const saved = updateGlobalMock.mock.calls[0][0]
    expect(saved.slug).toBe('site-design')
    expect(Object.keys(saved.data).sort()).toEqual(SITE_DESIGN_FIELDS.map((f) => f.name).sort())
  })

  it('drops keys that are not SiteDesign fields', async () => {
    const res = await POST(makeRequest({ colorBg: '#E4E2D8', id: 99, updatedAt: '2020-01-01', role: 'admin' }))

    expect(res.status).toBe(200)
    expect(updateGlobalMock).toHaveBeenCalledWith({ slug: 'site-design', data: { colorBg: '#E4E2D8' } })
  })

  it.each([
    ['a colour with a bracket left open', { colorBg: 'rgba(0, 0, 0, 0.5' }],
    ['an emptied colour', { colorHeading: '' }],
    ['a colour that is not text', { tapeColor: 7 }],
  ])('refuses %s, and says which value', async (_what, body) => {
    const res = await POST(makeRequest(body))

    expect(res.status).toBe(400)
    expect((await res.json()).error).toMatch(/colou?r/i)
    expect(updateGlobalMock).not.toHaveBeenCalled()
  })

  // Empty is how the navbar goes back to following the button colours.
  it('allows the navbar colours to be emptied', async () => {
    const res = await POST(makeRequest({ colorNavBg: '', colorNavText: '' }))

    expect(res.status).toBe(200)
  })

  it('rejects a body with no SiteDesign fields instead of writing an empty update', async () => {
    const res = await POST(makeRequest({ role: 'admin' }))

    expect(res.status).toBe(400)
    expect(updateGlobalMock).not.toHaveBeenCalled()
  })

  it('refuses a signed-in user who is not an admin', async () => {
    requireAdminUserMock.mockResolvedValue(NextResponse.json({ error: 'Forbidden' }, { status: 403 }))

    const res = await POST(makeRequest({ colorBg: '#ffffff' }))

    expect(res.status).toBe(403)
    expect(updateGlobalMock).not.toHaveBeenCalled()
  })

  it('rejects a body that is not JSON', async () => {
    const res = await POST(makeRequest('{not json'))

    expect(res.status).toBe(400)
    expect(updateGlobalMock).not.toHaveBeenCalled()
  })

  it('reports a failed save rather than claiming success', async () => {
    updateGlobalMock.mockRejectedValue(new Error('column "tape_shadow" does not exist'))

    const res = await POST(makeRequest({ colorBg: '#ffffff' }))

    expect(res.status).toBe(500)
  })
})
