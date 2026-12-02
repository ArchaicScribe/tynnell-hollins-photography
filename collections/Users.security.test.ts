import { describe, it, expect } from 'vitest'
import { Users } from './Users'

// The lockout after wrong passwords and the length of a password are the two things that
// stand between a guesser and an account.

type Args = { req: { user?: { id: number; role: string } | null } }

describe('who may unlock a locked account', () => {
  const unlock = (user: Args['req']['user']) =>
    (Users.access!.unlock as unknown as (args: Args) => boolean)({ req: { user } })

  it('lets an admin', () => {
    expect(unlock({ id: 1, role: 'admin' })).toBe(true)
  })

  it('refuses an editor and a visitor', () => {
    expect(unlock({ id: 2, role: 'editor' })).toBe(false)
    expect(unlock(null)).toBe(false)
  })
})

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

  it('accepts twelve characters', async () => {
    await expect(run('twelve-chars')).resolves.toBeUndefined()
  })

  it('leaves a save that does not change the password alone', async () => {
    await expect(run(undefined, 'update')).resolves.toBeUndefined()
    await expect(run('', 'update')).resolves.toBeUndefined()
  })
})
