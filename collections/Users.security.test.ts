import { describe, it, expect, beforeAll } from 'vitest'
import { createRequire } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { Users } from './Users'

// The length of a password is part of what stands between a guesser and an account.

describe('password length', () => {
  const run = async (password: unknown, operation = 'create') => {
    for (const hook of Users.hooks!.beforeOperation ?? []) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (hook as any)({ args: { data: { password } }, operation, req: {}, context: {} })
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

// The temporary password sits in an email inbox. Someone invited has to replace it with another.
describe('the password from the invite email', () => {
  const EMAILED = 'emailed-temporary-one'
  let stored: { salt: string; hash: string }

  // Built with Payload's own function, so a change in how it stores passwords is noticed here.
  beforeAll(async () => {
    const payloadDist = path.dirname(createRequire(import.meta.url).resolve('payload'))
    const file = path.join(payloadDist, 'auth/strategies/local/generatePasswordSaltHash.js')
    const { generatePasswordSaltHash } = await import(pathToFileURL(file).href)
    stored = await generatePasswordSaltHash({
      collection: { slug: 'users' },
      password: EMAILED,
      req: { payload: { config: { auth: { passwordHashIterations: 600_000 } } }, t: (key: string) => key },
    })
  })

  const flagged = () => ({ id: 7, mustChangePassword: true, ...stored })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const choose = async (password: string) => (Users.hooks!.beforeChange![0] as any)({
    operation: 'update', data: { password }, originalDoc: flagged(), req: { user: { id: 7 } },
  })

  it('cannot be chosen again as their own password', async () => {
    await expect(choose(EMAILED)).rejects.toThrow(/different from the one in your invite email/)
  })

  const signIn = async (user: Record<string, unknown>) => {
    for (const hook of Users.hooks!.beforeLogin ?? []) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (hook as any)({ user, req: {}, context: {} })
    }
  }
  const daysFromNow = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString()

  it('stops working once the invite has expired, and says how to get in', async () => {
    await expect(signIn({ mustChangePassword: true, tempPasswordExpiresAt: daysFromNow(-1) })).rejects.toThrow(/Forgot password/)
    await expect(signIn({ mustChangePassword: true, tempPasswordExpiresAt: daysFromNow(1) })).resolves.toBeUndefined()
    // Asked to change an old password by an admin: there was no invite, so nothing expires.
    await expect(signIn({ mustChangePassword: true, tempPasswordExpiresAt: null })).resolves.toBeUndefined()
  })

  // What the invite email failure tells an admin to do must not hand out a dead password.
  it('does not expire a password an admin sets on the account afterwards', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const saved = await (Users.hooks!.beforeChange![0] as any)({
      operation: 'update',
      data: { password: 'set-by-the-admin', mustChangePassword: true, tempPasswordExpiresAt: daysFromNow(-1) },
      originalDoc: { ...flagged(), tempPasswordExpiresAt: daysFromNow(-1) },
      req: { user: { id: 1 } },
    })

    expect(saved.tempPasswordExpiresAt).toBeNull()
  })

  it('is replaced by any other password, which ends the prompt', async () => {
    await expect(choose('a-new-personal-one')).resolves.toMatchObject({ mustChangePassword: false })
  })

  // "Forgot password" saves without the hook above, so it needs to end the prompt itself,
  // or the person is made to choose a password a second time.
  const reset = async (password: string, owner: Record<string, unknown> | null = flagged()) => {
    const req = { context: {}, payload: { db: { findOne: async () => owner } } }
    const args = { data: { token: 'reset-token', password } }
    for (const hook of Users.hooks!.beforeOperation ?? []) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (hook as any)({ args, operation: 'resetPassword', req, context: req.context })
    }
    // Payload hands this hook the account itself and saves that same object.
    const account = { ...owner, resetPasswordToken: 'reset-token' } as Record<string, unknown>
    for (const hook of Users.hooks!.beforeValidate ?? []) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (hook as any)({ data: account, operation: 'update', req, context: req.context })
    }
    return account
  }

  it('is not asked about again after they set their own with "Forgot password"', async () => {
    expect((await reset('a-new-personal-one')).mustChangePassword).toBe(false)
  })

  it('still has to be replaced when "Forgot password" is used to set it again', async () => {
    expect((await reset(EMAILED)).mustChangePassword).toBe(true)
  })
})
