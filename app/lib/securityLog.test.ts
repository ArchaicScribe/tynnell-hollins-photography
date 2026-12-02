import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { CollectionConfig } from 'payload'
import { clientIp, logRefusedRequest, logSecurity, withSecurityLog } from './securityLog'

const warn = vi.fn()

beforeEach(() => {
  warn.mockReset()
  vi.spyOn(console, 'warn').mockImplementation(warn)
})
afterEach(() => vi.restoreAllMocks())

const events = () => warn.mock.calls.map(([line]) => JSON.parse(String(line).replace('[security] ', '')))

const headers = new Headers({ 'x-forwarded-for': '203.0.113.9, 10.0.0.1' })

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (hook: unknown, args: unknown) => (hook as any)(args)

describe('logSecurity', () => {
  it('writes one searchable line, even when a value tries to start a new one', () => {
    logSecurity('example', { slug: 'a\n[security] {"event":"forged"}' })

    expect(warn).toHaveBeenCalledTimes(1)
    const line = String(warn.mock.calls[0][0])
    expect(line.startsWith('[security] {')).toBe(true)
    expect(line).not.toContain('\n')
  })

  it('cuts very long values short', () => {
    logSecurity('example', { slug: 'x'.repeat(5000) })

    expect(String(warn.mock.calls[0][0]).length).toBeLessThan(400)
  })

  it('takes the visitor address from the first forwarded hop', () => {
    expect(clientIp(headers)).toBe('203.0.113.9')
    expect(clientIp(new Headers())).toBe('unknown')
  })
})

describe('refused requests', () => {
  const req = { headers, method: 'POST', pathname: '/api/users/login', data: { email: 'Staff@Example.com', password: 'hunter2-hunter2' } }

  it('records a failed sign-in with who and where, never the password', () => {
    call(logRefusedRequest, { error: Object.assign(new Error('nope'), { name: 'AuthenticationError', status: 401 }), req })

    expect(events()).toEqual([{
      event: 'request-refused',
      reason: 'AuthenticationError',
      status: 401,
      method: 'POST',
      path: '/api/users/login',
      ip: '203.0.113.9',
      email: 'staff@example.com',
    }])
    expect(String(warn.mock.calls[0][0])).not.toContain('hunter2')
  })

  it('records a signed-in person being turned away', () => {
    call(logRefusedRequest, {
      error: Object.assign(new Error('no'), { name: 'Forbidden', status: 403 }),
      req: { headers, method: 'DELETE', pathname: '/api/users/1', user: { id: 7 } },
    })

    expect(events()[0]).toMatchObject({ reason: 'Forbidden', status: 403, userId: 7 })
  })

  it('leaves ordinary errors to the ordinary logs', () => {
    call(logRefusedRequest, { error: Object.assign(new Error('bad'), { status: 400 }), req })

    expect(warn).not.toHaveBeenCalled()
  })
})

describe('account and deletion records', () => {
  const existing = vi.fn()
  const users = withSecurityLog({ slug: 'users', fields: [], hooks: { afterDelete: [existing] } } as CollectionConfig)
  const galleries = withSecurityLog({ slug: 'galleries', fields: [] } as CollectionConfig)
  const req = { headers, user: { id: 1 } }
  const last = <T,>(list: T[] | undefined) => list![list!.length - 1]

  it('keeps the hooks a collection already had', () => {
    expect(users.hooks!.afterDelete![0]).toBe(existing)
    expect(users.hooks!.afterDelete).toHaveLength(2)
  })

  it('records who deleted what', () => {
    call(last(galleries.hooks!.afterDelete), { req, id: 12, doc: { id: 12 }, collection: { slug: 'galleries' } })

    expect(events()).toEqual([{ event: 'record-deleted', collection: 'galleries', id: 12, userId: 1, ip: '203.0.113.9' }])
  })

  it('records a sign-in', () => {
    call(last(users.hooks!.afterLogin), { req: { headers }, user: { id: 7 } })

    expect(events()).toEqual([{ event: 'signed-in', userId: 7, ip: '203.0.113.9' }])
  })

  it('records a new account and a role change', () => {
    call(last(users.hooks!.afterChange), { req, operation: 'create', doc: { id: 7, role: 'editor' } })
    call(last(users.hooks!.afterChange), { req, operation: 'update', doc: { id: 7, role: 'admin' }, previousDoc: { id: 7, role: 'editor' } })

    expect(events()).toMatchObject([
      { event: 'account-created', account: 7, role: 'editor', userId: 1 },
      { event: 'role-changed', account: 7, from: 'editor', to: 'admin', userId: 1 },
    ])
  })

  it('records a password change without the password', () => {
    call(last(users.hooks!.afterChange), {
      req: { ...req, data: { password: 'hunter2-hunter2' } },
      operation: 'update',
      doc: { id: 7, role: 'editor' },
      previousDoc: { id: 7, role: 'editor' },
    })

    expect(events()).toMatchObject([{ event: 'password-changed', account: 7, userId: 1 }])
    expect(String(warn.mock.calls[0][0])).not.toContain('hunter2')
  })

  it('says nothing about an edit that changes neither', () => {
    call(last(users.hooks!.afterChange), { req, operation: 'update', doc: { id: 7, role: 'editor' }, previousDoc: { id: 7, role: 'editor' } })

    expect(warn).not.toHaveBeenCalled()
  })

  it('records a password reset request', () => {
    call(last(users.hooks!.afterForgotPassword), { args: { data: { email: 'Staff@Example.com' }, req: { headers } } })

    expect(events()).toEqual([{ event: 'password-reset-requested', email: 'staff@example.com', ip: '203.0.113.9' }])
  })

  it('only watches sign-ins and accounts on the users collection', () => {
    expect(galleries.hooks!.afterLogin).toBeUndefined()
    expect(galleries.hooks!.afterChange).toBeUndefined()
  })
})

describe('the real configuration', () => {
  it('has the records switched on', async () => {
    const config = await (await import('@payload-config')).default

    expect(config.hooks?.afterError).toContain(logRefusedRequest)
    const bySlug = Object.fromEntries(config.collections.map((c) => [c.slug, c]))
    expect(bySlug.users.hooks.afterLogin?.length).toBeGreaterThan(0)
    expect(bySlug.galleries.hooks.afterDelete?.length).toBeGreaterThan(0)
    // Loading the whole configuration takes a few seconds alone, far longer with every file running.
  }, 90_000)
})
