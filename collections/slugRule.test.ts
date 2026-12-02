import { describe, it, expect } from 'vitest'
import { Pages } from './Pages'
import { Posts } from './Posts'
import { Galleries } from './Galleries'

// A web address part ends up in links, redirects, emails and the sitemap.
type Validate = (value: unknown, options: unknown) => true | string

const rule = (collection: { fields: unknown[] }) =>
  (collection.fields as { name?: string; validate?: Validate }[]).find((f) => f.name === 'slug')!.validate!

describe.each([['pages', Pages], ['posts', Posts], ['galleries', Galleries]] as const)('%s web address', (_, collection) => {
  it.each(['about', 'home-builder', 'untitled-1796000000000', 'smith-2026', 'my-'])('accepts %s', (slug) => {
    expect(rule(collection)(slug, {})).toBe(true)
  })

  it.each(['/evil.example', '\\evil', 'a/b', 'x"><a href=y', 'a b', 'Caps', 'a&b', ''])('refuses %j', (slug) => {
    expect(typeof rule(collection)(slug, {})).toBe('string')
  })
})
