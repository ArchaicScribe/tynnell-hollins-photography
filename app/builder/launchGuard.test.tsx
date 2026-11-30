import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactElement } from 'react'

vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }) }))

import { pageRenderData } from '@/app/lib/builderPreview'
import { config } from './puck.config'
import { layoutForSlug } from './pageLayouts'
import { fillPlaceholders } from './placeholderWords'

// The pages as they are published today (their layout filled with placeholder words), drawn
// the way a visitor gets them.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const components = config.components as Record<string, any>

async function visitorMarkup(slug: string) {
  const data = await pageRenderData({ title: 'Page Name', content: fillPlaceholders(layoutForSlug(slug)!) })
  return data.content
    .map((b) => renderToStaticMarkup(components[b.type].render({ ...components[b.type].defaultProps, ...b.props, puck: {} }) as ReactElement))
    .join('')
}

describe.each(['wedding-photography', 'portraits', 'portfolio-builder', 'contact'])('a visitor on %s', (slug) => {
  it('sees no placeholder text', async () => {
    expect(await visitorMarkup(slug)).not.toContain('[Placeholder]')
  })

  it('sees no empty headings left behind', async () => {
    expect((await visitorMarkup(slug)).match(/<(h[1-3])[^>]*>\s*<\/\1>/g)).toBeNull()
  })
})

describe.each(['wedding-photography', 'portraits', 'contact'])('the top of %s', (slug) => {
  it('is headed by the page name', async () => {
    expect(await visitorMarkup(slug)).toMatch(/<h1[^>]*>Page Name<\/h1>/)
  })
})
