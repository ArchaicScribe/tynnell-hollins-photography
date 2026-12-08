import { pbkdf2, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

// Whether a password is the one already saved on an account. Payload does not export its own
// check, so these are its stored formats (auth/strategies/local/generatePasswordSaltHash.js).
// collections/Users.security.test.ts builds a hash with Payload's function to notice a change.
const FORMATS = [
  { prefix: 'pbkdf2-sha256-v1:', iterations: 600_000, keyLength: 32 },
  { prefix: 'pbkdf2-sha256-100k-v1:', iterations: 100_000, keyLength: 32 },
]
// Hashes saved before Payload added a prefix.
const UNPREFIXED = { prefix: '', iterations: 25_000, keyLength: 512 }

export async function isStoredPassword(password: string, account: { salt?: unknown; hash?: unknown }): Promise<boolean> {
  const { salt, hash } = account
  if (typeof salt !== 'string' || typeof hash !== 'string') return false
  const { prefix, iterations, keyLength } = FORMATS.find((f) => hash.startsWith(f.prefix)) ?? UNPREFIXED
  const expected = Buffer.from(hash.slice(prefix.length), 'hex')
  const actual = await promisify(pbkdf2)(password, salt, iterations, keyLength, 'sha256')
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}
