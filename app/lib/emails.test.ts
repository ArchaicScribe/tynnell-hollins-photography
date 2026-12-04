import { describe, it, expect } from 'vitest'
import { inquiryEmailHtml, clientAcknowledgmentEmailHtml, clientReceiptEmailHtml, templatedCtaEmailHtml, oooReturnNotificationEmailHtml } from './emails'

describe('templatedCtaEmailHtml button', () => {
  // The link is built from a gallery's web address, which a signed-in editor can change.
  it('keeps the link and label inside the button', () => {
    const html = templatedCtaEmailHtml({
      eyebrowText: 'e', headingHtml: 'h', bodyHtml: 'b',
      ctaHref: 'https://x.test/portfolio/a"></a><a href="https://evil.example">Sign in',
      ctaLabel: '<img src=x>',
    })

    expect(html).not.toContain('<a href="https://evil.example"')
    expect(html).not.toContain('<img src=x>')
  })
})

describe('the inquiry email to Tynnell', () => {
  const everything = {
    name: 'Jane Doe', email: 'jane@example.com', phone: '555-123-4567', contactPreference: 'Text', sessionType: 'Wedding',
    partnerName: 'Sam', date: '2026-06-14', location: 'Albuquerque, NM', howHeard: 'Instagram', message: 'We would love to book!',
  }

  it('tells her everything the visitor filled in, with the date in words', () => {
    const html = inquiryEmailHtml(everything)

    for (const value of Object.values({ ...everything, date: 'June 14, 2026' })) expect.soft(html).toContain(value)
  })

  it('leaves out what was not filled in, in both emails', () => {
    const html = inquiryEmailHtml({ name: 'Ana', email: 'ana@example.com', sessionType: 'Wedding', message: 'Hi', location: '', howHeard: '' })
    const confirmation = clientAcknowledgmentEmailHtml({ name: 'Ana', sessionType: 'Wedding' })

    expect(html).not.toMatch(/Phone|Preferred Contact|Desired Date|Location|How They Found You|Partner|undefined/)
    expect(confirmation).not.toContain(' on <strong>')
    expect(confirmation).not.toContain('undefined')
  })
})

describe('other emails', () => {
  it('confirmation promises a reply within 48 hours, unless she is away', () => {
    const fields = { name: 'Jane', sessionType: 'Wedding' }

    expect(clientAcknowledgmentEmailHtml(fields)).toContain("I'll be in touch within 48 hours")
    const away = clientAcknowledgmentEmailHtml({ ...fields, oooMessage: 'I am away until August 1st.' })
    expect(away).toContain('I am away until August 1st.')
    expect(away).not.toContain("I'll be in touch within 48 hours")
  })

  it('confirmation links to real pages', () => {
    const html = clientAcknowledgmentEmailHtml({ name: 'Jane', sessionType: 'Wedding' })

    expect(html).toContain("href='https://tynnellhollinsphotography.com/portfolio'")
    expect(html).toContain("href='https://tynnellhollinsphotography.com/services'")
  })

  it('return notice links to the studio, never the raw admin', () => {
    const html = oooReturnNotificationEmailHtml({ internalLabel: 'Trip', returnDate: 'May 5' })

    expect(html).toContain('https://tynnellhollinsphotography.com/studio')
    expect(html).not.toContain('/admin')
  })

  it('deposit receipt tells the client what they paid and for what', () => {
    const html = clientReceiptEmailHtml({ clientName: 'Jane', packageName: 'Engagement Session', amountPaid: '$100' }).replace(/<\/?strong>/g, '')

    expect(html).toContain('your $100 deposit for Engagement Session has been received.')
  })
})
