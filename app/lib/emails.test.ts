import { describe, it, expect } from 'vitest'
import { inquiryEmailHtml, clientAcknowledgmentEmailHtml, clientReceiptEmailHtml, templatedCtaEmailHtml } from './emails'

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

describe('inquiryEmailHtml', () => {
  const fields = {
    name: 'Jane Doe',
    email: 'jane@example.com',
    phone: '555-123-4567',
    contactPreference: 'Email',
    sessionType: 'Wedding',
    date: '2026-08-15',
    location: 'Albuquerque, NM',
    howHeard: 'Instagram',
    message: 'We would love to book a session!',
  }

  it('contains the expected field values', () => {
    const html = inquiryEmailHtml(fields)
    expect(html).toContain('Jane Doe')
    expect(html).toContain('jane@example.com')
    expect(html).toContain('Wedding')
    expect(html).toContain('We would love to book a session!')
  })

  it('omits optional rows when location and howHeard are blank', () => {
    const html = inquiryEmailHtml({ ...fields, location: '', howHeard: '' })
    expect(html).not.toContain('How They Found You')
  })
})

describe('clientAcknowledgmentEmailHtml', () => {
  const fields = {
    name: 'Jane Doe',
    sessionType: 'Wedding',
    date: '2026-08-15',
  }

  it('renders the default response note when no OOO message is set', () => {
    const html = clientAcknowledgmentEmailHtml(fields)
    expect(html).toContain('Jane Doe')
    expect(html).toContain('Wedding')
    expect(html).toContain("I'll be in touch within 48 hours")
  })

  it('renders the OOO message when provided', () => {
    const html = clientAcknowledgmentEmailHtml({ ...fields, oooMessage: 'I am away until August 1st.' })
    expect(html).toContain('I am away until August 1st.')
    expect(html).not.toContain("I'll be in touch within 48 hours")
  })
})

describe('inquiry emails without phone, preference or date', () => {
  it('leaves the phone, preference and date rows out of the notification', () => {
    const html = inquiryEmailHtml({ name: 'Ana', email: 'ana@example.com', sessionType: 'Wedding', partnerName: 'Sam', message: 'Hi', location: '', howHeard: '' })

    expect(html).toContain('Sam')
    expect(html).not.toContain('Phone')
    expect(html).not.toContain('Preferred Contact')
    expect(html).not.toContain('Desired Date')
    expect(html).not.toContain('undefined')
  })

  it('leaves the "on <date>" phrase out of the acknowledgment when no date was sent', () => {
    const html = clientAcknowledgmentEmailHtml({ name: 'Ana', sessionType: 'Wedding' })

    expect(html).toContain('Wedding</strong> session')
    expect(html).not.toContain(' on <strong>')
    expect(html).not.toContain('undefined')
  })
})

describe('the invite and return emails', () => {
  it('invite says a studio account, since an invited person may be an editor', async () => {
    const { adminInviteEmailHtml } = await import('./emails')
    const html = adminInviteEmailHtml({ name: 'Rowan', email: 'r@x.test', tempPassword: 'abc', loginUrl: 'https://x.test/admin/login' })

    expect(html).toContain('a studio account')
    expect(html).not.toContain('admin account')
  })

  it('return notice links to the studio, not the raw admin', async () => {
    const { oooReturnNotificationEmailHtml } = await import('./emails')
    const html = oooReturnNotificationEmailHtml({ internalLabel: 'Trip', returnDate: 'May 5' })

    expect(html).toContain('https://tynnellhollinsphotography.com/studio')
    expect(html).not.toContain('/admin')
  })

  it('acknowledgment links to the portfolio and services pages', async () => {
    const { clientAcknowledgmentEmailHtml } = await import('./emails')
    const html = clientAcknowledgmentEmailHtml({ name: 'Jane', sessionType: 'Wedding' })

    expect(html).toContain("href='https://tynnellhollinsphotography.com/portfolio'")
    expect(html).toContain("href='https://tynnellhollinsphotography.com/services'")
    expect(html).not.toContain('${SITE_URL}')
  })
})

describe('what clients read', () => {
  const ack = (over: Partial<Parameters<typeof clientAcknowledgmentEmailHtml>[0]>) =>
    clientAcknowledgmentEmailHtml({ name: 'Jane', sessionType: 'Wedding', ...over }).replace(/<\/?strong>/g, '')

  it('writes the date in words', () => {
    expect(ack({ date: '2026-06-14' })).toContain('a Wedding session on June 14, 2026.')
    expect(inquiryEmailHtml({ name: 'J', email: 'j@x.test', sessionType: 'Wedding', date: '2026-06-14', message: 'Hi' })).toContain('June 14, 2026')
  })

  it('leaves anything that is not a date as it was typed', () => {
    expect(ack({ date: 'next summer' })).toContain('on next summer.')
  })

  it('reads as a sentence for every kind of session', () => {
    expect(ack({ sessionType: 'Engagement' })).toContain('about an Engagement session.')
    expect(ack({ sessionType: 'Other' })).toContain('about a session.')
    expect(ack({ sessionType: '' })).toContain('about a session.')
  })

  // A package may be named "Wedding session" or "The Full Day".
  it('names the package in the receipt without adding words to it', () => {
    const html = clientReceiptEmailHtml({ clientName: 'Jane', packageName: 'Engagement Session', amountPaid: '$100' }).replace(/<\/?strong>/g, '')

    expect(html).toContain('your $100 deposit for Engagement Session has been received.')
  })
})
