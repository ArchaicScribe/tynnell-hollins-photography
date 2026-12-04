'use client'
import { useEffect, useRef } from 'react'
import { motionAllowed } from '@/app/hooks/parallax'

// Sits inside a pinned ("Scroll overlap") section and decides where it catches.
// A section taller than the screen pins once its end is in view, so nothing in
// it is covered before it can be read. Without motion it does not pin at all.
export function PinOffset() {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const section = ref.current?.parentElement
    if (!section) return
    const place = () => {
      const pins = motionAllowed(window, document)
      section.style.position = pins ? 'sticky' : 'relative'
      section.style.top = pins ? `${Math.min(0, window.innerHeight - section.offsetHeight)}px` : ''
    }
    place()
    window.addEventListener('resize', place)
    // Photos and fonts arriving change the height after the first measure.
    const watcher = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place)
    watcher?.observe(section)
    return () => {
      window.removeEventListener('resize', place)
      watcher?.disconnect()
    }
  }, [])

  return <span ref={ref} hidden />
}
