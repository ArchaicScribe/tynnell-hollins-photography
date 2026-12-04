import { describe, it, expect } from 'vitest'
import { assertExpectedState } from './publish-placeholder-pages'

const doc = (n: number) => ({ root: {}, content: Array.from({ length: n }, () => ({ type: 'Hero', props: {} })) })

// The script overwrites live pages, so anything changed since it was written must stop it.
describe('placeholder publish guards', () => {
  it('goes ahead only on a page it knows, left exactly as expected', () => {
    expect(() => assertExpectedState({ id: 39, slug: 'contact', published: true, content: doc(1), draft_content: doc(5) })).not.toThrow()
    expect(() => assertExpectedState({ id: 33, slug: 'about', published: true, content: doc(9), draft_content: null })).toThrow(/not one/)
    expect(() => assertExpectedState({ id: 39, slug: 'contact', published: true, content: doc(1), draft_content: doc(6) })).toThrow(/edited/)
    expect(() => assertExpectedState({ id: 52, slug: 'portraits', published: true, content: doc(13), draft_content: null })).toThrow(/published/)
  })
})
