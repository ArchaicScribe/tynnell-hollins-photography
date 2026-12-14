import { describe, it, expect, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Data } from '@measured/puck'
import { Render } from '@measured/puck/rsc'

// The site fetches the data of linked pages ahead of time. A picture the server draws itself is
// marked in that data as "download now", so every visitor's phone fetched the opening pictures of
// pages they had not opened (about 1.8 MB on each page). PageImage is drawn by the browser instead.
vi.mock('payload', () => ({ getPayload: async () => ({}) }))
vi.mock('@payload-config', () => ({ default: {} }))
vi.mock('./PageImage', () => ({ default: () => createElement('browser-picture') }))

const { config } = await import('./puck.config')

const URL_A = 'https://media.example/a.jpg'
const html = (type: string, props: Record<string, unknown>) =>
  renderToStaticMarkup(createElement(Render, { config, data: { root: {}, content: [{ type, props: { id: 'one', ...props } }] } as Data }))

describe('pictures at the top of a builder page', () => {
  it.each([
    ['Hero', { imageUrl: URL_A, height: '60vh' }],
    ['SplitImageText', { imageUrl: URL_A, heading: 'Hello', body: 'Words' }],
    ['FullWidthImage', { imageUrl: URL_A, navHero: true }],
    ['PhotoGallery', { images: [{ url: URL_A }], layout: 'masonry' }],
  ])('are left to the browser to ask for: %s', (type, props) => {
    const page = html(type, props)

    expect(page).toContain('<browser-picture')
    expect(page).not.toMatch(/<img(?![^>]*loading="lazy")/)
  })
})
