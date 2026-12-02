// The only addresses the sign-in cookie is accepted from (payload.config.ts `csrf`). A page
// anywhere else, including another address on our own domain, cannot act as the person
// signed in. A new domain for the studio must be added here, or its saves are refused.
import { CANONICAL_URL, SITE_URL } from './constants'

type Env = Record<string, string | undefined>

export function trustedOrigins(env: Env = process.env): string[] {
  // Vercel supplies these for each deployment, previews included.
  const deployment = [env.VERCEL_URL, env.VERCEL_BRANCH_URL, env.VERCEL_PROJECT_PRODUCTION_URL]
    .filter(Boolean)
    .map((host) => `https://${host}`)
  const configured = env.APP_URL && URL.canParse(env.APP_URL) ? [new URL(env.APP_URL).origin] : []
  const local = env.VERCEL ? [] : ['http://localhost:3000', 'http://localhost:3001']
  return [...new Set([CANONICAL_URL, SITE_URL, ...configured, ...deployment, ...local])]
}
