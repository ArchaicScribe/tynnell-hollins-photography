// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { Render } from '@measured/puck/rsc'
import { config } from './puck.config'

// Services, Blog and Testimonials open on a photo canvas whose words used the theme's dark
// colours, so they could hardly be read over the dark photo.
const LIGHT = '#ECE9E0'
const text = (words: string, extra: Record<string, unknown> = {}) => ({
  type: 'TextElement',
  props: { id: words, text: words, variant: 'body', align: 'left', x: 8, y: 28, width: 60, height: 20, rotate: 0, ...extra },
})
const photo = (size: number) => ({
  type: 'ImageElement',
  props: { id: `photo-${size}`, url: '/a.jpg', x: 0, y: 0, width: size, height: size, rotate: 0 },
})

function draw(elements: unknown[], section: Record<string, unknown> = {}) {
  const data = { content: [{ type: 'FreeformSection', props: { id: 'canvas', canvasHeight: '65vh', elements, ...section } }], root: {} }
  document.body.innerHTML = renderToStaticMarkup(<Render config={config} data={data} />)
}

// The words the stylesheet turns light: every element matched by a rule that sets the colour.
function turnedLight(): string[] {
  const css = [...document.querySelectorAll('style')].map((s) => s.textContent).join('\n')
  const selectors = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => m[1].includes('data-freeform-text') && new RegExp(`color:\\s*${LIGHT}\\s*!important`).test(m[2]))
    .flatMap((m) => m[1].split(',').map((s) => s.trim()))
  return [...new Set(selectors.flatMap((s) => [...document.querySelectorAll(s)].map((el) => el.textContent ?? '')))]
}

describe('words on a photo canvas', () => {
  it('are light over a photo that fills the canvas', () => {
    draw([photo(100), text('Over the photo')])

    expect(turnedLight()).toEqual(['Over the photo'])
  })

  it('keep the theme colours beside a small photo', () => {
    draw([photo(40), text('On the page')])

    expect(turnedLight()).toEqual([])
  })

  it('are light over a background photo set on the section', () => {
    draw([text('Over the background')], { backgroundImage: '/bg.jpg' })

    expect(turnedLight()).toEqual(['Over the background'])
  })

  it('keep the theme colours when she chooses them, even over a photo', () => {
    draw([photo(100), text('My colours', { textColour: 'theme' })])

    expect(turnedLight()).toEqual([])
  })

  it('are light anywhere when she chooses light', () => {
    draw([text('Always light', { textColour: 'light' })])

    const el = [...document.querySelectorAll('p')].find((p) => p.textContent === 'Always light')!
    expect(el.style.color).toBe('rgb(236, 233, 224)')
  })

  it('offers the choice in the editor, automatic unless changed', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const block = (config.components as Record<string, any>).TextElement

    expect(block.fields.textColour.options.map((o: { value: string }) => o.value)).toEqual(['auto', 'light', 'theme'])
    expect(block.defaultProps.textColour).toBe('auto')
  })
})
