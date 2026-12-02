import { describe, it, expect, vi } from 'vitest'
import type { ReactElement } from 'react'

// The editor's canvas uses the site's fonts through variables that next/font defines on <html>.
// Without them every font choice made in Design falls back to a system font in the editor.

vi.mock('@/app/fonts/fonts', () => {
  const face = (name: string) => ({ variable: `font-${name}` })
  return Object.fromEntries(
    ['tangerine', 'poppinsHeading', 'poppinsBody', 'abrilFatface', 'cormorant', 'barlow', 'jost', 'parisienne', 'birthstone', 'archivo', 'robotoMono'].map((n) => [n, face(n)]),
  )
})
vi.mock('../(site)/styles/tokens.css', () => ({}))

const { default: BuilderLayout } = await import('./layout')

describe('the builder layout', () => {
  it('defines every site font on the document, as the live site does', () => {
    const html = BuilderLayout({ children: null }) as ReactElement<{ className: string }>
    const classes = html.props.className.split(' ')

    for (const font of ['tangerine', 'poppinsHeading', 'poppinsBody', 'abrilFatface', 'cormorant', 'barlow', 'jost', 'parisienne', 'birthstone', 'archivo', 'robotoMono']) {
      expect(classes).toContain(`font-${font}`)
    }
  })
})
