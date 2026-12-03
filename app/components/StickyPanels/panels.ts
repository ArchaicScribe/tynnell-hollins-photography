export type StickyPanel = { imageUrl: string; heading: string; text: string }

const hasContent = (p: StickyPanel) => Boolean(p.heading?.trim() || p.text?.trim() || p.imageUrl?.trim())

export const filledPanels = (panels: StickyPanel[] | undefined) => (panels ?? []).filter(hasContent)

// The photo for the panel in view. A panel without its own photo keeps the
// nearest earlier one, so the pinned photo never goes blank mid-scroll. If no
// earlier panel has a photo either, fall forward to the first one that does, so
// it is filled from the start.
export function photoFor(panels: StickyPanel[], activeIndex: number): StickyPanel | null {
  for (let i = activeIndex; i >= 0; i--) if (panels[i]?.imageUrl) return panels[i]
  return panels.find((p) => p.imageUrl) ?? null
}
