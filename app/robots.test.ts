import { describe, it, expect } from 'vitest'
import robots from './robots'

describe('robots.txt', () => {
  it('points search engines to the sitemap', () => {
    expect(robots().sitemap).toBe('https://www.tynnellhollinsphotography.com/sitemap.xml')
  })

  it('keeps the studio tools out of search', () => {
    const rules = robots().rules as { disallow: string[] }
    expect(rules.disallow).toEqual(expect.arrayContaining(['/admin', '/builder', '/api/', '/gallery-editor']))
  })
})
