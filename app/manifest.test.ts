import { describe, it, expect, vi } from 'vitest'

// The colours a phone uses when the site is saved to the home screen or shown in a browser's
// toolbar come from the Design settings, like the rest of the site, not from the old dark palette.

vi.mock('@/app/lib/siteDesign', () => ({ getSiteDesign: async () => ({ colorBg: '#E4E2D8' }) }))
vi.mock('@/app/lib/siteConfig', () => ({ getSiteConfig: async () => ({ title: 'Rowan Lee Photography' }) }))

const { default: manifest } = await import('./manifest')

describe('manifest', () => {
  it('uses the background colour set in Design', async () => {
    const m = await manifest()

    expect(m.theme_color).toBe('#E4E2D8')
    expect(m.background_color).toBe('#E4E2D8')
  })

  it('uses the business name set in Site Settings', async () => {
    expect((await manifest()).name).toBe('Rowan Lee Photography')
  })
})
