import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { Render } from '@measured/puck/rsc'

vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }) }))

import { pageRenderData } from '@/app/lib/builderPreview'
import { config } from './puck.config'

// Services, Testimonials and Blog open on a freeform photo canvas whose headline was a
// paragraph, so those pages had no main heading for search engines or screen readers.
const text = (id: string, words: string, variant: string) => ({
  type: 'TextElement',
  props: { id, text: words, variant, x: 0, y: 0, width: 50, height: 20, rotate: 0, align: 'left' },
})
const canvas = (elements: unknown[]) => ({ type: 'FreeformSection', props: { id: 'canvas', canvasHeight: '65vh', elements } })
const draw = async (content: unknown[]) =>
  renderToStaticMarkup(<Render config={config} data={await pageRenderData({ title: 'Blog', content: { content, root: {} } })} />)
const mainHeadings = (markup: string) => [...markup.matchAll(/<h1[^>]*>(.*?)<\/h1>/g)].map((m) => m[1])

describe('page main heading', () => {
  it('makes the opening canvas headline the main heading, once', async () => {
    const markup = await draw([canvas([text('a', 'The Journal', 'heading'), text('b', 'Second line', 'heading'), text('c', 'Words', 'body')])])

    expect(mainHeadings(markup)).toEqual(['The Journal'])
  })

  it('adds none where the page already has a Hero headline', async () => {
    const markup = await draw([
      { type: 'Hero', props: { id: 'h', heading: 'Welcome', height: '60vh', layout: 'bottom' } },
      canvas([text('a', 'A note', 'heading')]),
    ])

    expect(mainHeadings(markup)).toEqual(['Welcome'])
  })

  it('leaves a canvas further down the page alone', async () => {
    const markup = await draw([{ type: 'Spacer', props: { id: 's', height: '2rem' } }, canvas([text('a', 'A note', 'heading')])])

    expect(mainHeadings(markup)).toEqual([])
  })
})

// A screen reader jumps straight to the main landmark to skip the menu. Pages built in the
// website editor had none, while the hand-built pages (Book, Privacy, Terms) did.
describe('page main landmark', () => {
  it('gives every editor page exactly one, holding the page content', async () => {
    const markup = await draw([{ type: 'Spacer', props: { id: 's', height: '2rem' } }])

    expect(markup.match(/<main[\s>]/g)).toHaveLength(1)
    expect(markup).toMatch(/<main[^>]*>[\s\S]*<\/main>/)
  })
})
