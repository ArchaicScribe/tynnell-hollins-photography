import { describe, it, expect, vi, beforeEach } from 'vitest'

const findGlobalMock = vi.fn()

vi.mock('payload', () => ({
  getPayload: vi.fn().mockResolvedValue({ findGlobal: findGlobalMock }),
}))

vi.mock('@payload-config', () => ({ default: {} }))

const { getSiteConfig } = await import('./siteConfig')

beforeEach(() => {
  vi.clearAllMocks()
})

// A saved empty string means "none" and must win over the built-in default, or she could never
// remove a social link or the location line.
describe('the site settings the public site reads', () => {
  const FIELDS = ['instagramUrl', 'tiktokUrl', 'pinterestUrl', 'facebookUrl', 'footerLocation', 'footerBio'] as const

  it('shows what she saved and keeps blank what she cleared', async () => {
    findGlobalMock.mockResolvedValue({ footerBio: 'Photographing real moments.', footerLocation: 'Albuquerque, New Mexico' })
    expect(await getSiteConfig()).toMatchObject({ footerBio: 'Photographing real moments.', footerLocation: 'Albuquerque, New Mexico' })

    findGlobalMock.mockResolvedValue(Object.fromEntries(FIELDS.map((field) => [field, ''])))
    const cleared = await getSiteConfig()
    for (const field of FIELDS) expect.soft(cleared[field], field).toBe('')
  })

  it('uses the built-in defaults for what was never saved, or cannot be read', async () => {
    const defaults = {
      instagramUrl: 'https://instagram.com/tynnellhollinsphotography',
      footerLocation: 'Based in New Mexico | Travel Worldwide',
    }
    findGlobalMock.mockResolvedValue({ instagramUrl: null })
    expect(await getSiteConfig()).toMatchObject(defaults)

    findGlobalMock.mockRejectedValue(new Error('database down'))
    expect(await getSiteConfig()).toMatchObject(defaults)
  })

  it('never hands the site an unsafe menu card link', async () => {
    findGlobalMock.mockResolvedValue({
      menuCards: [
        { id: 'abc', title: 'The wedding experience', linkLabel: 'Get the details', href: '/services', imageUrl: null },
        { id: 'def', title: 'Unsafe', linkLabel: '', href: 'javascript:alert(1)', imageUrl: null },
      ],
    })

    expect((await getSiteConfig()).menuCards.map((card) => card.href)).toEqual(['/services'])
  })
})
