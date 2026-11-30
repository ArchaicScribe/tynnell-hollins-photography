// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { Render } from '@measured/puck/rsc'
import { readFileSync } from 'fs'
import path from 'path'
import { config } from './puck.config'

// The footer takes the navbar colour, the bands the button colour. The last band of a page
// meets the footer, so its bottom fade must end in the footer's colour or a line shows as soon
// as the two settings differ (and an olive band there faded to the page ground, a light stripe).
const css = readFileSync(path.resolve(__dirname, '../(site)/globals.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const footerRules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /--color-nav-bg/.test(m[2]) && /::after/.test(m[1]))
const band = (id: string, background: string) => ({ type: 'CTA', props: { id, heading: id, hideUntilFilled: false, background } })

describe('the last band on a page', () => {
  it.each(['var(--color-btn-hover, #2E2A19)', 'var(--color-btn-bg, #6F6950)'])('fades into the footer colour (%s), and only the last one', (background) => {
    document.body.innerHTML = renderToStaticMarkup(
      <Render config={config} data={{ content: [band('first', background), { type: 'Spacer', props: { id: 's', height: '1rem' } }, band('last', background)], root: {} }} />,
    )
    const matched = footerRules
      .flatMap((m) => m[1].split(',').map((s) => s.trim().replace(/::after$/, '')))
      .flatMap((selector) => [...document.querySelectorAll(selector)].map((el) => el.querySelector('h2')?.textContent))

    expect(matched).toEqual(['last'])
  })
})
