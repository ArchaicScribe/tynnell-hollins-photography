// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, within, cleanup } from '@testing-library/react'
import type { SiteConfigData } from '@/app/lib/siteConfig'
import type { FooterData } from '@/app/lib/footerData'

const siteMock = vi.fn()
const footerMock = vi.fn()

vi.mock('payload', () => ({ getPayload: vi.fn() }))
vi.mock('@payload-config', () => ({ default: {} }))
// The real file stays for instagramHandle; only the database read is replaced.
vi.mock('@/app/lib/siteConfig', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/lib/siteConfig')>()),
  getSiteConfig: () => siteMock(),
}))
vi.mock('@/app/lib/footerData', () => ({ getFooterData: () => footerMock() }))

const { default: Footer } = await import('./Footer')

const baseSite: SiteConfigData = {
  title: 'Tynnell Hollins Photography',
  email: 'hello@tynnell.test',
  phone: '',
  instagramUrl: 'https://instagram.com/tynnellhollinsphotography',
  facebookUrl: 'https://facebook.com/tynnell',
  tiktokUrl: 'https://tiktok.com/@tynnellhollinsphotography',
  pinterestUrl: 'https://pinterest.com/tynnell',
  shareImageUrl: '',
  footerBio: 'Photographing real moments.',
  footerLocation: 'Albuquerque, New Mexico',
  menuCards: [],
}

const baseFooter: FooterData = { stripPhotos: [], builderLinks: [], hasTerms: false, hasPrivacy: false, emptyPages: [] }

async function renderFooter({ site = {}, footer = {} }: { site?: Partial<SiteConfigData>; footer?: Partial<FooterData> } = {}) {
  siteMock.mockResolvedValue({ ...baseSite, ...site })
  footerMock.mockResolvedValue({ ...baseFooter, ...footer })
  return render(await Footer({}))
}

const link = (name: string) => screen.queryByRole('link', { name })

beforeEach(() => {
  vi.clearAllMocks()
})

describe('the footer', () => {
  it('shows how to reach her, as saved in Site Settings', async () => {
    await renderFooter()

    expect(link('hello@tynnell.test')).toHaveAttribute('href', 'mailto:hello@tynnell.test')
    expect(screen.getByText('Albuquerque, New Mexico')).toBeInTheDocument()
    expect(link('@tynnellhollinsphotography')).toHaveAttribute('href', 'https://instagram.com/tynnellhollinsphotography')
    expect(link('Work with me')).toHaveAttribute('href', '/contact')
    expect(screen.getByText('Photographing real moments.')).toBeInTheDocument()
  })

  // The setting was once saved and shown nowhere.
  it('shows her phone number as one a phone can dial, once she fills it in', async () => {
    await renderFooter()
    expect(document.querySelector('a[href^="tel:"]')).toBeNull()
    cleanup()

    await renderFooter({ site: { phone: ' +1 (575) 555-0123 ' } })
    expect(link('+1 (575) 555-0123')).toHaveAttribute('href', 'tel:+15755550123')
  })
  // Facebook was once saved but never shown.
  it('links each social profile that is saved', async () => {
    await renderFooter()

    const social = within(screen.getByRole('list', { name: 'Social links' }))
    for (const [name, href] of [
      ['Instagram', baseSite.instagramUrl],
      ['Facebook', baseSite.facebookUrl],
      ['TikTok', baseSite.tiktokUrl],
      ['Pinterest', baseSite.pinterestUrl],
    ]) {
      expect.soft(social.queryByRole('link', { name }), name).toHaveAttribute('href', href)
    }
  })

  it('leaves out whatever she has cleared, with no dead icon or empty space', async () => {
    await renderFooter({ site: { pinterestUrl: '' } })
    expect(link('Pinterest')).toBeNull()
    expect(link('Instagram')).toBeInTheDocument()
    cleanup()

    const { container } = await renderFooter({
      site: { instagramUrl: '', facebookUrl: '', tiktokUrl: '', pinterestUrl: '', footerBio: '' },
    })
    expect(screen.queryByRole('list', { name: 'Social links' })).toBeNull()
    expect(container.querySelector('p:empty')).toBeNull()
  })

  it('lists the site pages, then builder pages flagged for the menu', async () => {
    await renderFooter({ footer: { builderLinks: [{ label: 'Pricing', href: '/pricing' }] } })

    const nav = screen.getByRole('navigation', { name: 'Footer navigation' })

    expect(within(nav).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
      '/', '/about', '/wedding-photography', '/portraits', '/portfolio',
      '/services', '/testimonials', '/blog', '/contact', '/pricing',
    ])
  })

  it('does not send visitors to a page with nothing on it', async () => {
    await renderFooter({ footer: { emptyPages: ['/testimonials', '/blog'] } })

    expect(link('Testimonials')).toBeNull()
    expect(link('Blog')).toBeNull()
    expect(link('Services')).toBeInTheDocument()
  })

  it('links Terms and Privacy only when those pages are published', async () => {
    for (const [hasTerms, hasPrivacy] of [[true, true], [true, false], [false, true], [false, false]]) {
      await renderFooter({ footer: { hasTerms, hasPrivacy } })
      const when = `terms ${hasTerms}, privacy ${hasPrivacy}`

      expect.soft(link('Terms and conditions')?.getAttribute('href') ?? null, when).toBe(hasTerms ? '/terms-and-conditions' : null)
      expect.soft(link('Privacy statement')?.getAttribute('href') ?? null, when).toBe(hasPrivacy ? '/privacy-statement' : null)
      cleanup()
    }
  })
})
