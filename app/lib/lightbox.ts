// Behaviour shared by the two full-screen photo viewers (album and portfolio grid).
import { useRef, type TouchEvent } from 'react'

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'

// Keeps the Tab key inside an open dialog by wrapping from one end to the other.
export function wrapTab(e: KeyboardEvent, dialog: HTMLElement | null) {
  const items = Array.from(dialog?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])
  if (items.length === 0) return
  const first = items[0]
  const last = items[items.length - 1]
  if (e.shiftKey) {
    if (document.activeElement === first) { e.preventDefault(); last.focus() }
  } else if (document.activeElement === last) {
    e.preventDefault()
    first.focus()
  }
}

// A one-finger sideways swipe changes photo. Two fingers are a pinch, and once zoomed in a
// finger moves around the photo, so neither counts.
export function useSwipe(prev: () => void, next: () => void) {
  const startX = useRef<number | null>(null)
  return {
    onTouchStart: (e: TouchEvent) => {
      startX.current = e.touches.length > 1 ? null : e.touches[0].clientX
    },
    onTouchEnd: (e: TouchEvent) => {
      if (startX.current === null) return
      const delta = e.changedTouches[0].clientX - startX.current
      startX.current = null
      if (Math.abs(delta) < 50 || (window.visualViewport?.scale ?? 1) > 1.01) return
      e.stopPropagation()
      if (delta < 0) next()
      else prev()
    },
  }
}
