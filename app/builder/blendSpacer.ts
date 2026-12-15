// A Spacer that carries one section's colour into the next, so two blocks with different
// backgrounds meet in a slow fade instead of a hard line.
//
// The fade is eased (smoothstep), not a straight line: a straight gradient between two flat
// colours shows a visible edge where it starts and stops, an eased one starts and ends gently.
// Colours are mixed by the browser (color-mix) so they follow /design, and the steps are close
// enough together that no band shows in the middle.

const STEPS = 10

export function blendBackground(from?: string, to?: string): string | undefined {
  // A page saved before blending existed has neither, and a half-chosen blend stays plain space.
  if (!from || !to || from === 'none' || to === 'none') return undefined
  if (from === to) return from
  const stops = [`${from} 0%`]
  for (let i = 1; i < STEPS; i++) {
    const t = i / STEPS
    const weight = Math.round(t * t * (3 - 2 * t) * 100)
    stops.push(`color-mix(in srgb, ${to} ${weight}%, ${from}) ${Math.round(t * 100)}%`)
  }
  stops.push(`${to} 100%`)
  return `linear-gradient(to bottom, ${stops.join(', ')})`
}
