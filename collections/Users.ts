import { APIError, type Access, type CollectionBeforeOperationHook, type CollectionConfig } from 'payload'
import { isAdmin } from '@/app/lib/access'
import { MIN_PASSWORD_LENGTH } from '@/app/lib/passwordRules'
import { SESSION_SECONDS } from '@/app/lib/session'
import { limitSignInTries } from '@/app/lib/signInLimit'
import { isStoredPassword } from '@/app/lib/storedPassword'

// Payload's own minimum is 3 characters. A beforeOperation hook is the one place that sees a
// new password on create, update and reset alike. It also runs at sign-in, where the password
// is an existing one and must not be judged.
const SETS_A_PASSWORD = ['create', 'update', 'resetPassword']

const requireLongPassword: CollectionBeforeOperationHook = ({ args, operation }) => {
  if (!SETS_A_PASSWORD.includes(operation)) return
  const password = (args as { data?: { password?: unknown } }).data?.password
  if (typeof password === 'string' && password.length > 0 && password.length < MIN_PASSWORD_LENGTH) {
    throw new APIError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`, 400, undefined, true)
  }
}

// "Forgot password" saves the account without the beforeChange hook below. Note here whether the
// owner of the reset link is replacing their invite password, for the beforeValidate hook.
const noteResetEndsInvite: CollectionBeforeOperationHook = async ({ args, operation, req }) => {
  if (operation !== 'resetPassword') return
  const { token, password } = (args as { data?: { token?: unknown; password?: unknown } }).data ?? {}
  if (typeof token !== 'string' || !token || typeof password !== 'string' || !password) return
  const owner = (await req.payload.db.findOne({
    collection: 'users',
    req,
    where: { resetPasswordToken: { equals: token } },
  })) as { mustChangePassword?: boolean; salt?: string; hash?: string } | null
  if (owner?.mustChangePassword && !(await isStoredPassword(password, owner))) {
    req.context.endsInvite = true
  }
}

// Admins manage everyone; editors can only see/update their own account (e.g.
// changing their own password via the admin's Account page).
const isAdminOrSelf: Access = ({ req, id }) => {
  if (req.user?.role === 'admin') return true
  if (!req.user) return false
  if (id === undefined) return { id: { equals: req.user.id } }
  return req.user.id === id
}

export const Users: CollectionConfig = {
  slug: 'users',
  auth: {
    tokenExpiration: SESSION_SECONDS,
    // Payload's default sends the sign-in cookie over plain http too.
    cookies: { secure: process.env.NODE_ENV === 'production', sameSite: 'Lax' },
    // Anyone can ask for a reset email to any address, so one address gets one every five
    // minutes at most (the default is every 15 seconds).
    forgotPassword: { minRequestInterval: 5 * 60 * 1000 },
  },
  access: {
    read: isAdminOrSelf,
    update: isAdminOrSelf,
    create: isAdmin,
    delete: isAdmin,
    // Payload's default lets any signed-in person unlock any account, which would let an
    // editor remove the lockout that guards an admin's password.
    unlock: isAdmin,
  },
  admin: {
    useAsTitle: 'email',
    description: 'Admin accounts that can log into this dashboard.',
    components: {
      views: {
        list: {
          Component: './components/admin/UsersGridView#UsersGridView',
        },
      },
    },
  },
  fields: [
    {
      name: 'editHeader',
      type: 'ui',
      admin: {
        components: {
          Field: './components/admin/UsersEditHeader#UsersEditHeader',
        },
      },
    },
    {
      name: 'name',
      type: 'text',
      label: 'Full Name',
    },
    {
      name: 'role',
      type: 'select',
      label: 'Role',
      required: true,
      defaultValue: 'admin',
      options: [
        { label: 'Admin', value: 'admin' },
        { label: 'Content Editor', value: 'editor' },
      ],
      admin: {
        position: 'sidebar',
        description:
          'Admin: full access, including Users, Site Config, Booking Settings, and Availability. Content Editor: can manage Photos, Galleries, Blog Posts, Testimonials, Services, and Pages, but not those admin-only areas.',
      },
      // Only an admin can change a role - otherwise an editor could self-escalate
      // (or de-escalate another admin) via a direct update call.
      access: {
        update: isAdmin,
      },
    },
    {
      name: 'mustChangePassword',
      type: 'checkbox',
      label: 'Must Change Password on Next Login',
      defaultValue: false,
      // Kept in the sign-in token so proxy.ts can hold the person at the password prompt
      // without a database read on every request.
      saveToJWT: true,
      admin: {
        position: 'sidebar',
        description: 'When checked, the user is prompted to set a new password before using the studio.',
      },
    },
  ],
  hooks: {
    beforeOperation: [limitSignInTries, requireLongPassword, noteResetEndsInvite],
    beforeValidate: [
      // During a password reset Payload passes the account itself and saves that same object, so
      // it is changed here rather than returned. The new sign-in is made after this.
      ({ data, context }) => {
        if (context.endsInvite && data) data.mustChangePassword = false
        return data
      },
    ],
    beforeChange: [
      // The flag clears when the owner picks a new password, never because their own request
      // said so. An admin can still clear it on someone else's account.
      async ({ data, originalDoc, operation, req }) => {
        if (operation !== 'update' || !originalDoc?.mustChangePassword || !req.user) return data
        if (req.user.id !== originalDoc.id) return data
        const chosePassword = typeof data.password === 'string' && data.password.length > 0
        if (chosePassword && (await isStoredPassword(data.password, originalDoc))) {
          throw new APIError('Choose a password different from the one in your invite email.', 400, undefined, true)
        }
        return { ...data, mustChangePassword: !chosePassword }
      },
    ],
  },
}
