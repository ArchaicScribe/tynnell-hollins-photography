import { describe, it, expect } from 'vitest'
import { cleanMenuCards } from './menuCards'

const wedding = { title: 'The wedding experience', linkLabel: 'Get the details', href: '/services', imageUrl: 'https://media.example/w.jpg' }

describe('menu cards', () => {
  // The link is on every page, so a javascript: or data: value would run for every visitor.
  it('accepts a page on this site or a secure link, and nothing else', () => {
    const hrefs = ['/contact', 'https://calendly.com/x', 'javascript:alert(1)', 'data:text/html,x', 'http://plain.example', '//evil.example', '/\\evil.example', 'services']

    // One card per call: a single list would stop at the card limit.
    expect(hrefs.filter((href) => cleanMenuCards([{ ...wedding, href }]).length === 1)).toEqual(['/contact', 'https://calendly.com/x'])
    expect(cleanMenuCards([{ ...wedding, imageUrl: 'javascript:alert(1)' }])).toEqual([{ ...wedding, imageUrl: '' }])
  })

  it('tidies what she typed, and drops a card with no title or no link', () => {
    expect(cleanMenuCards([{ ...wedding, title: '  The wedding experience ', href: ' /services ', linkLabel: '' }])).toEqual([wedding])
    expect(cleanMenuCards([{ ...wedding, title: '' }, { ...wedding, href: '  ' }])).toEqual([])
  })
})
