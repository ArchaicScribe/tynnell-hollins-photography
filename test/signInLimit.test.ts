import { describe, it, expect, vi, beforeEach } from 'vitest'
import { Users } from '@/collections/Users'

// Payload locks one account after five wrong passwords, but nothing slowed one visitor trying
// many accounts, or asking for reset emails over and over.

const safeLimit = vi.hoisted(() => vi.fn())
vi.mock('@/app/lib/ratelimit', () => ({
  loginRatelimit: 'login-limit',
  passwordResetRatelimit: 'reset-limit',
  safeLimit,
}))

type Hook = (args: Record<string, unknown>) => unknown
const run = async (operation: string, headers: Record<string, string> = { 'x-forwarded-for': '203.0.113.9' }) => {
  for (const hook of (Users.hooks?.beforeOperation ?? []) as Hook[]) {
    await hook({ operation, args: { data: {} }, req: { headers: new Headers(headers) } })
  }
}

beforeEach(() => safeLimit.mockReset().mockResolvedValue({ success: true }))

describe('sign-in attempts from one address', () => {
  it.each([['login', 'login-limit'], ['forgotPassword', 'reset-limit']])('%s is counted', async (operation, limiter) => {
    await run(operation)

    expect(safeLimit).toHaveBeenCalledWith(limiter, '203.0.113.9')
  })

  it.each(['login', 'forgotPassword'])('%s is refused once the limit is used up', async (operation) => {
    safeLimit.mockResolvedValue({ success: false })

    await expect(run(operation)).rejects.toMatchObject({ status: 429, message: 'Too many attempts. Please wait a while and try again.' })
  })

  it('counts nothing else', async () => {
    for (const operation of ['read', 'update', 'create', 'refresh']) await run(operation)

    expect(safeLimit).not.toHaveBeenCalled()
  })

  // Scripts and server code have no visitor address, and must not share one allowance.
  it('leaves server code alone', async () => {
    await run('login', {})

    expect(safeLimit).not.toHaveBeenCalled()
  })
})
