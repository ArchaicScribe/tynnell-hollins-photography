import { describe, it, expect } from 'vitest'
import robots from './robots'

describe('robots.txt', () => {
  it('keeps the studio tools out of search and points to the sitemap', () => {
    const { rules, sitemap } = robots()

    expect((rules as { disallow: string[] }).disallow).toEqual(expect.arrayContaining(['/admin', '/builder', '/api/', '/gallery-editor']))
    expect(sitemap).toBe('https://www.tynnellhollinsphotography.com/sitemap.xml')
  })
})
