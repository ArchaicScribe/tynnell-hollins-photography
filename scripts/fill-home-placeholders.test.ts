import { describe, it, expect } from 'vitest'
import { assertHomeState } from './fill-home-placeholders'

const doc = (n: number) => ({ root: {}, content: Array.from({ length: n }, () => ({ type: 'Hero', props: {} })) })
const home = { id: 43, slug: 'home-builder', published: true, content: doc(11), draft_content: null }

// The script overwrites the live Home page.
describe('Home placeholder guard', () => {
  it('goes ahead only on Home, left exactly as expected', () => {
    expect(() => assertHomeState(home)).not.toThrow()
    expect(() => assertHomeState({ ...home, id: 33, slug: 'about' })).toThrow(/not the Home/)
    expect(() => assertHomeState({ ...home, draft_content: doc(11) })).toThrow(/draft/)
    expect(() => assertHomeState({ ...home, content: doc(12) })).toThrow(/edited/)
  })
})
