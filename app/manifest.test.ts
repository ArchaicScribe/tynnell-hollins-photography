import { describe, it, expect, vi } from 'vitest'

// What a phone shows when the site is saved to the home screen follows her settings.

vi.mock('@/app/lib/siteDesign', () => ({ getSiteDesign: async () => ({ colorBg: '#E4E2D8' }) }))
vi.mock('@/app/lib/siteConfig', () => ({ getSiteConfig: async () => ({ title: 'Rowan Lee Photography' }) }))

const { default: manifest } = await import('./manifest')

describe('manifest', () => {
  it('uses the business name and background colour she has set', async () => {
    expect(await manifest()).toMatchObject({ name: 'Rowan Lee Photography', theme_color: '#E4E2D8', background_color: '#E4E2D8' })
  })
})
