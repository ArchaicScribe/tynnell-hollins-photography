import { describe, it, expect } from 'vitest'
import { Pages } from './Pages'
import { Posts } from './Posts'
import { Galleries } from './Galleries'

// A web address ends up in links, redirects, emails and the sitemap.
type Validate = (value: unknown, options: unknown) => true | string

const rule = (collection: { fields: unknown[] }) =>
  (collection.fields as { name?: string; validate?: Validate }[]).find((f) => f.name === 'slug')!.validate!

describe.each([['pages', Pages], ['posts', Posts], ['galleries', Galleries]] as const)('%s web address', (_, collection) => {
  it('cannot lead off the site, break out of a link or be left empty', () => {
    for (const slug of ['/evil.example', '\\evil', 'x"><a href=y', 'a b', '']) {
      expect.soft(typeof rule(collection)(slug, {}), slug).toBe('string')
    }
  })

  // The gallery editor saves while the address is still being typed, so it may end in a hyphen.
  it('accepts the kinds of address already in use', () => {
    for (const slug of ['home-builder', 'untitled-1796000000000', 'my-']) {
      expect.soft(rule(collection)(slug, {}), slug).toBe(true)
    }
  })
})
