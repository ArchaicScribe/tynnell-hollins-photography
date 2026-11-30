import { describe, it, expect } from 'vitest'
import { Users } from './Users'

// With no setting, Payload signs people out after two hours, which meant signing in again
// and again during a working day. Alex chose a week (2026-11-30).
describe('Users sign-in length', () => {
  it('keeps a password sign-in for a week', () => {
    expect((Users.auth as { tokenExpiration?: number }).tokenExpiration).toBe(60 * 60 * 24 * 7)
  })
})
