// Checks for theme values, which are written into a style tag as they are. Client safe.

/**
 * One complete piece of CSS: every bracket and quote closed and nothing escaped. A value that
 * leaves one open swallows the settings written after it.
 */
export function isWholeCssValue(value: string): boolean {
  if (value.includes('\\')) return false
  let depth = 0
  let quote = ''
  for (const char of value) {
    if (quote) {
      if (char === quote) quote = ''
    } else if (char === '"' || char === "'") quote = char
    else if (char === '(') depth++
    else if (char === ')' && --depth < 0) return false
  }
  return depth === 0 && quote === ''
}

const COLOR_SHAPE = /^(#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|[a-z]+|(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark|var)\(.*\))$/i

/** A CSS colour: a hex code, a colour name or a colour function. */
export function isCssColor(value: string): boolean {
  const colour = value.trim()
  return COLOR_SHAPE.test(colour) && isWholeCssValue(colour) && !/[<>{};"']|\/\*/.test(colour)
}
