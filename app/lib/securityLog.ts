import type {
  AfterErrorHook,
  CollectionAfterChangeHook,
  CollectionAfterDeleteHook,
  CollectionAfterForgotPasswordHook,
  CollectionAfterLoginHook,
  CollectionConfig,
} from 'payload'

// One line per security event, so they can all be found by searching the host's logs for
// "[security]". Never pass a password, a token, or a visitor's email address. A staff sign-in
// address is allowed: it says which account someone is trying.

type Detail = string | number | boolean | null | undefined

const MAX_VALUE = 200

export function logSecurity(event: string, details: Record<string, Detail> = {}): void {
  const cut = Object.fromEntries(
    Object.entries(details).map(([key, value]) => [key, typeof value === 'string' ? value.slice(0, MAX_VALUE) : value]),
  )
  // JSON keeps a value with a line break in it from looking like a second record.
  console.warn(`[security] ${JSON.stringify({ event, ...cut })}`)
}

// x-forwarded-for is set by Vercel's edge network.
export function clientIp(headers: Headers): string {
  return headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown'
}

const staffEmail = (value: unknown): string | undefined =>
  typeof value === 'string' ? value.trim().toLowerCase() : undefined

// Failed sign-ins and anything else Payload's API refuses.
export const logRefusedRequest: AfterErrorHook = ({ error, req }) => {
  const { status, name } = error as Error & { status?: number }
  if (status !== 401 && status !== 403) return
  logSecurity('request-refused', {
    reason: name,
    status,
    method: req.method,
    path: req.pathname,
    ip: clientIp(req.headers),
    userId: req.user?.id,
    email: staffEmail((req.data as { email?: unknown } | undefined)?.email),
  })
}

const logDelete: CollectionAfterDeleteHook = ({ req, id, collection }) => {
  logSecurity('record-deleted', { collection: collection.slug, id, userId: req.user?.id, ip: clientIp(req.headers) })
}

const logSignIn: CollectionAfterLoginHook = ({ req, user }) => {
  // Payload signs the person in as the last step of a password reset.
  if (req.pathname?.endsWith('/reset-password')) {
    logSecurity('password-reset-completed', { account: user.id, ip: clientIp(req.headers) })
  }
  logSecurity('signed-in', { userId: user.id, ip: clientIp(req.headers) })
}

const logAccountChange: CollectionAfterChangeHook = ({ req, operation, doc, previousDoc }) => {
  const who = { userId: req.user?.id, ip: clientIp(req.headers) }
  if (operation === 'create') {
    logSecurity('account-created', { account: doc.id, role: doc.role, ...who })
    return doc
  }
  if (previousDoc && previousDoc.role !== doc.role) {
    logSecurity('role-changed', { account: doc.id, from: previousDoc.role, to: doc.role, ...who })
  }
  if (typeof (req.data as { password?: unknown } | undefined)?.password === 'string') {
    logSecurity('password-changed', { account: doc.id, ...who })
  }
  return doc
}

const logResetRequest: CollectionAfterForgotPasswordHook = ({ args }) => {
  const { data, req } = args as { data?: { email?: unknown }; req: { headers: Headers } }
  logSecurity('password-reset-requested', { email: staffEmail(data?.email), ip: clientIp(req.headers) })
}

// Adds the records to a collection without disturbing the hooks it already has.
export function withSecurityLog(collection: CollectionConfig): CollectionConfig {
  const hooks = { ...collection.hooks }
  hooks.afterDelete = [...(hooks.afterDelete ?? []), logDelete]
  if (collection.slug === 'users') {
    hooks.afterLogin = [...(hooks.afterLogin ?? []), logSignIn]
    hooks.afterChange = [...(hooks.afterChange ?? []), logAccountChange]
    hooks.afterForgotPassword = [...(hooks.afterForgotPassword ?? []), logResetRequest]
  }
  return { ...collection, hooks }
}
