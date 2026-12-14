import { describe, it, expect, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Render } from '@measured/puck/rsc'

// A block stores only a picture's address, so the words describing it (for screen readers and
// search engines) have to be looked up when the page is prepared for a visitor.
vi.mock('next/headers', () => ({ draftMode: async () => ({ isEnabled: false }) }))
const PHOTOS = [
  { url: 'https://media.example/shore.jpg', alt: 'A couple laughing by the shore', sizes: { card: { url: 'https://media.example/shore-card.jpg' } } },
  { url: 'https://media.example/DSC04806.jpg', alt: 'DSC04806', sizes: {} },
]
vi.mock('payload', () => ({ getPayload: async () => ({ find: async () => ({ docs: PHOTOS }) }) }))
vi.mock('@payload-config', () => ({ default: {} }))

const { config } = await import('./puck.config')
const { pageRenderData } = await import('@/app/lib/builderPreview')

async function shown(type: string, props: Record<string, unknown>) {
  const data = await pageRenderData({ content: { root: {}, content: [{ type, props: { id: 'one', ...props } }] } })
  return renderToStaticMarkup(createElement(Render, { config, data }))
}

const altOf = (page: string, file: string, host = 'media') => new RegExp(`<img[^>]*src="https://${host}.example/${file}"[^>]*>`).exec(page)?.[0].match(/ alt="([^"]*)"/)?.[1]

describe('photos on a builder page', () => {
  it.each([
    ['at the top of a page', 'Hero', { imageUrl: 'https://media.example/shore-card.jpg', height: '60vh' }],
    ['in a changing picture', 'SplitImageText', { imageUrl: 'https://media.example/shore-card.jpg', extraPhotos: [{ imageUrl: 'https://media.example/DSC04806.jpg' }], heading: 'Hello', body: 'Words' }],
  ])('carry the description written for them, %s', async (_where, type, props) => {
    expect(altOf(await shown(type, props), 'shore-card.jpg')).toBe('A couple laughing by the shore')
  })

  // Pages keep the address a photo had when it was placed, and the photo domain has changed before.
  it('are still described when the photo\'s web address has changed since it was placed', async () => {
    expect(altOf(await shown('Hero', { imageUrl: 'https://old-address.example/shore-card.jpg', height: '60vh' }), 'shore-card.jpg', 'old-address')).toBe('A couple laughing by the shore')
  })

  it('do not read out a file name as a description', async () => {
    expect(altOf(await shown('Hero', { imageUrl: 'https://media.example/DSC04806.jpg', height: '60vh' }), 'DSC04806.jpg')).toBe('')
  })
})
