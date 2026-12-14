import { describe, it, expect, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Data } from '@measured/puck'
import { Render } from '@measured/puck/rsc'
import { markNavHero } from '@/app/lib/navHero'

// A phone on a slow connection shares it between every picture asked for at once. Pictures further
// down a page were fetched alongside the one on screen, which took 5 to 8 seconds to appear.
vi.mock('payload', () => ({ getPayload: async () => ({}) }))
vi.mock('@payload-config', () => ({ default: {} }))

const { config } = await import('./puck.config')

const page = (content: { type: string; props: Record<string, unknown> }[]) =>
  renderToStaticMarkup(createElement(Render, { config, data: markNavHero({ root: {}, content } as Data) }))
const picture = (html: string, src: string) => html.match(new RegExp(`<img[^>]*src="${src}"[^>]*>`))?.[0] ?? ''
const atOnce = (html: string, src: string) => picture(html, src) !== '' && !picture(html, src).includes('loading="lazy"')

describe('which pictures a page asks for straight away', () => {
  it('only the ones it opens on', () => {
    const html = page([
      { type: 'Hero', props: { id: 'open', layout: 'portrait', bandImageUrl: '/band.jpg', imageUrl: '/front.jpg' } },
      { type: 'SplitImageText', props: { id: 'next', imageUrl: '/below.jpg', heading: 'Hello', body: 'Words' } },
      { type: 'Hero', props: { id: 'later', imageUrl: '/far.jpg', height: '60vh' } },
      { type: 'PhotoGallery', props: { id: 'grid', images: [{ url: '/grid.jpg' }], layout: 'masonry' } },
    ])

    expect(['/band.jpg', '/front.jpg'].filter((src) => atOnce(html, src))).toEqual(['/band.jpg', '/front.jpg'])
    expect(['/below.jpg', '/far.jpg', '/grid.jpg'].filter((src) => atOnce(html, src))).toEqual([])
    // and the opening ones go to the front of the queue, ahead of the page's other downloads
    expect(['/band.jpg', '/front.jpg'].filter((src) => /fetchpriority="high"/i.test(picture(html, src)))).toEqual(['/band.jpg', '/front.jpg'])
  })
})
