import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

// Left over from the dark colour scheme: focused fields and links looked exactly
// like unfocused ones on the light page, so keyboard users lost their place.
const css = (file: string) => readFileSync(path.resolve(__dirname, '..', file), 'utf8')
const rules = (file: string, selector: RegExp) =>
  [...css(file).matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => selector.test(m[1])).map((m) => m[2])

describe('keyboard focus can be seen', () => {
  it('darkens the border of a focused inquiry field', () => {
    const [body] = rules('(site)/contact/ContactForm.module.css', /\.input:focus/)

    expect(body).toContain('border-color: var(--color-detail)')
  })

  it.each(['components/Footer/Footer.module.css', 'components/MobileMenu/MobileMenu.module.css'])(
    'keeps an outline on the links in %s',
    (file) => {
      const dimmed = rules(file, /(link|Link)[^,{]*:focus-visible/)

      expect(dimmed.length).toBeGreaterThan(0)
      // The site's own ring colour all but vanishes on olive, so each takes its text colour.
      for (const body of dimmed) expect(body).toContain('outline-color: currentColor')
    },
  )

  it('rings the footer name link in a colour that shows on olive', () => {
    const [body] = rules('components/Footer/Footer.module.css', /\.brand:focus-visible/)

    expect(body).toContain('outline-color: currentColor')
  })
})
