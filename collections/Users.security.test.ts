import { describe, it, expect } from 'vitest'
import { Users } from './Users'

// The length of a password is part of what stands between a guesser and an account.

describe('password length', () => {
  const run = async (password: unknown, operation = 'create') => {
    for (const hook of Users.hooks!.beforeOperation ?? []) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (hook as any)({ args: { data: { password } }, operation, req: {} })
    }
  }

  it.each(['create', 'update', 'resetPassword'])('refuses a short password on %s', async (operation) => {
    await expect(run('elevenchars', operation)).rejects.toThrow(/at least 12 characters/)
  })

  // Payload runs this hook at sign-in too. A password chosen before the rule must still work.
  it('never gets in the way of signing in with an older, shorter password', async () => {
    await expect(run('elevenchars', 'login')).resolves.toBeUndefined()
  })

  it('accepts twelve characters, and a save that does not change the password', async () => {
    await expect(run('twelve-chars')).resolves.toBeUndefined()
    await expect(run(undefined, 'update')).resolves.toBeUndefined()
    await expect(run('', 'update')).resolves.toBeUndefined()
  })
})
