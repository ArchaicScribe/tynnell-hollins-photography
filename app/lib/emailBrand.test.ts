import { describe, it, expect, vi, beforeEach } from 'vitest'

// The emails clients get carry the business name, location line, contact email and Instagram
// link. Those used to be fixed in the code, so changing them in Site Settings changed the
// website but not the emails.

const findGlobal = vi.fn()
vi.mock('payload', () => ({ getPayload: async () => ({ findGlobal }) }))
vi.mock('@payload-config', () => ({ default: {} }))

const { emailBrandFrom, getEmailBrand } = await import('./emailBrand')
const { DEFAULT_SITE_CONFIG } = await import('./siteConfig')
const { DEFAULT_EMAIL_BRAND, clientAcknowledgmentEmailHtml, clientReceiptEmailHtml, templatedCtaEmailHtml, freebieEmailHtml } = await import('./emails')

const config = {
  ...DEFAULT_SITE_CONFIG,
  title: 'Rowan Lee Photography',
  footerLocation: 'Based in Santa Fe',
  email: 'hi@rowanlee.test',
  instagramUrl: 'https://instagram.com/rowanlee',
}

beforeEach(() => {
  findGlobal.mockReset()
})

describe('emailBrandFrom', () => {
  it('takes the name, location, email and Instagram link from Site Settings', () => {
    expect(emailBrandFrom(config)).toEqual({
      name: 'Rowan Lee Photography',
      location: 'Based in Santa Fe',
      email: 'hi@rowanlee.test',
      instagramUrl: 'https://instagram.com/rowanlee',
      instagramHandle: '@rowanlee',
    })
  })

  it('makes every value safe to put in an email', () => {
    const brand = emailBrandFrom({ ...config, title: 'Rowan <b>&</b> Lee', footerLocation: '"Santa Fe"', email: 'a"b@x.test' })

    expect(brand.name).toBe('Rowan &lt;b&gt;&amp;&lt;/b&gt; Lee')
    expect(brand.location).toBe('&quot;Santa Fe&quot;')
    expect(brand.email).toBe('a&quot;b@x.test')
  })

  it.each(['javascript:alert(1)', 'http://instagram.com/x', '/instagram', 'instagram.com/x', ''])('leaves out an Instagram link of %j', (url) => {
    const brand = emailBrandFrom({ ...config, instagramUrl: url })

    expect(brand.instagramUrl).toBe('')
    expect(brand.instagramHandle).toBe('')
  })

  it('has no default that differs from the website\'s own defaults', () => {
    expect(emailBrandFrom(DEFAULT_SITE_CONFIG)).toEqual(DEFAULT_EMAIL_BRAND)
  })
})

describe('getEmailBrand', () => {
  it('reads Site Settings', async () => {
    findGlobal.mockResolvedValue({ title: 'Rowan Lee Photography', email: 'hi@rowanlee.test', instagramUrl: 'https://instagram.com/rowanlee', footerLocation: 'Santa Fe' })

    expect(await getEmailBrand()).toMatchObject({ name: 'Rowan Lee Photography', location: 'Santa Fe', email: 'hi@rowanlee.test' })
  })

  it('falls back to the defaults when Site Settings cannot be read, so an email still goes out', async () => {
    findGlobal.mockRejectedValue(new Error('database down'))

    expect(await getEmailBrand()).toEqual(DEFAULT_EMAIL_BRAND)
  })
})

describe('the emails clients receive', () => {
  const brand = emailBrandFrom(config)
  const cta = { eyebrowText: 'Your gallery', headingHtml: 'Hello', bodyHtml: 'Body', ctaHref: 'https://example.test/g', ctaLabel: 'View' }
  const emails: Array<[string, (b?: typeof brand) => string]> = [
    ['acknowledgment', (b) => clientAcknowledgmentEmailHtml({ name: 'Jane', sessionType: 'Wedding' }, b)],
    ['booking receipt', (b) => clientReceiptEmailHtml({ clientName: 'Jane', packageName: 'Wedding', amountPaid: '$500' }, b)],
    ['gallery email', (b) => templatedCtaEmailHtml(cta, b)],
    ['freebie', (b) => freebieEmailHtml({ firstName: 'Jane', title: 'Guide', url: 'https://example.test/guide.pdf' }, b)],
  ]

  describe.each(emails)('the %s', (_name, build) => {
    it('uses the configured name, location, email and Instagram link', () => {
      const html = build(brand)

      expect(html).toContain('Rowan Lee Photography')
      expect(html).toContain('Based in Santa Fe')
      expect(html).toContain('mailto:hi@rowanlee.test')
      expect(html).toContain('href="https://instagram.com/rowanlee"')
      expect(html).toContain('@rowanlee')
    })

    it('shows none of the old fixed values once they are changed', () => {
      const html = build(brand)

      expect(html).not.toContain('Albuquerque')
      expect(html).not.toContain('instagram.com/tynnellhollinsphotography')
      expect(html).not.toContain('hello@tynnellhollinsphotography.com')
    })

    it('leaves out the location line and the Instagram link when they are cleared', () => {
      const html = build({ ...brand, location: '', instagramUrl: '', instagramHandle: '' })

      expect(html).not.toContain('Based in Santa Fe')
      expect(html).not.toContain('instagram.com')
      expect(html).not.toContain('href=""')
    })

    it('looks as before for anyone who passes no brand', () => {
      const html = build()

      expect(html).toContain(DEFAULT_EMAIL_BRAND.name)
      expect(html).toContain('mailto:hello@tynnellhollinsphotography.com')
    })
  })
})
