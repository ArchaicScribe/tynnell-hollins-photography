import { describe, it, expect } from 'vitest'
import { motionAllowed } from './parallax'

// Some people are made ill by moving pages.
describe('motionAllowed', () => {
  const doc = (animations?: string) => ({ documentElement: { getAttribute: (n: string) => (n === 'data-animations' ? (animations ?? null) : null) } })
  const win = (reduce: boolean) => ({ matchMedia: () => ({ matches: reduce }) })

  it('stops motion for the reduced-motion setting and for the Design switch', () => {
    expect(motionAllowed(win(false), doc())).toBe(true)
    expect(motionAllowed(win(true), doc())).toBe(false)
    expect(motionAllowed(win(false), doc('off'))).toBe(false)
  })

  it('still works in a browser with no matchMedia', () => {
    expect(motionAllowed({} as never, doc())).toBe(true)
    expect(motionAllowed({} as never, doc('off'))).toBe(false)
  })
})
