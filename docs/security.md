# Security notes

What protects the site, where each rule lives, and what was checked on 2026-12-15 (a full sweep
ahead of taking payments). Read this before adding a route, a collection field that feeds a price,
or anything that fetches an address.

## Who can do what

- **Visitors** can read the public pages, send an inquiry, open a protected album with its
  password, and start a booking checkout (once `COMING_SOON` is off). Nothing else.
- **Editors** (`role: editor`) can change content: photos, galleries, posts, pages, testimonials,
  and the words on a service. They cannot change settings, the design, users, or what a deposit
  costs.
- **Admins** (`role: admin`) can do everything, including `Services.depositAmount`, Site Settings,
  Site Design, Booking Settings, Availability and inviting users.
- A collection with no `access` block is open to any signed-in user in Payload. Give anything that
  matters an explicit rule from `app/lib/access.ts`, and add the case to
  `collections/access.test.ts`.
- Studio write routes use `requireBuilderUser` (any signed-in user) or `requireAdminUser` (admin
  only), both in `app/lib/builderAuth.ts`. Every one returns 401 to a signed-out request. The
  full list is in the API routes table in `CLAUDE.md`.

## Sign-in

- The sign-in cookie is secure and SameSite Lax in production and lasts a week
  (`app/lib/session.ts`). Payload accepts it only from the addresses in `app/lib/siteOrigins.ts`.
- Sign-in is limited to 10 attempts per address per 15 minutes and password reset requests to 5 per
  hour (`app/lib/signInLimit.ts`); the account lock still applies if Redis is down.
- An invited user must change the emailed password before anything else (`mustChangePassword`,
  enforced in `proxy.ts`); the temporary password expires after 7 days.
- Protected albums: the password is checked at `/api/gallery-auth` (10 per address per 15 minutes,
  fails closed). The cookie is signed with the album's password hash and an end date
  (`app/lib/galleryAccess.ts`), so changing the password signs everyone out.

## Money

See "Payments (Stripe)" in `CLAUDE.md`. In short: the server decides the price, only an admin can
change it, the webhook alone says "paid", and checkout is closed until launch. The Stripe-side
steps (restricted key, one webhook endpoint, rolled secret, Sensitive env vars, two-step sign-in,
one real refunded deposit) are in `docs/launch-checklist.md`.

## Things the site fetches

The server only fetches addresses that come from its own storage or database (the watermark, the
share card, photo downloads), checks they point at our storage, and refuses redirects
(`redirect: 'error'`). `next.config.mjs` limits `/_next/image` to our own storage hosts. A new
feature that fetches an address from a request must do the same.

## Database

Hand-written SQL is parameterized (`app/lib/galleryDownloads.ts`) or builds only from numbers and
fixed lists (`scripts/migrate-db.mjs`, the favorites lock). Request data is never used as a Payload
`where` key. Payload's schema push is off (`push: false`) and must stay off.

## Headers and policy

A strict Content Security Policy (`next.config.mjs`): no remote fonts or styles, scripts only from
the site, Vercel Analytics and Turnstile. HSTS and the usual headers are on. `/admin` redirects to
`/studio` by design.

## Logs

`app/lib/securityLog.ts` writes one `[security] {json}` line for failed and successful sign-ins,
refused requests, account changes, deletions, album password misses, rate limits, bot check
refusals and cron refusals. Search Vercel runtime logs for `[security]`. Never pass passwords,
tokens or visitors' email addresses to it. The Hobby plan keeps only about an hour of logs.

## Sweep of 2026-12-15

Checked, nothing exploitable found:

- Every studio write route and every read feed answered 401 signed out (live).
- Payload's own REST routes for every collection and global answered 403 signed out, including
  `where` filters on hidden fields. GraphQL and its playground are off. `/api/payload-preferences`
  answered 403.
- `/.env`, `/.git/config` and `/payload-types.ts` serve the landing page, not files. Path
  traversal on the photo file route answered 404.
- The login `?redirect=` does not leave the site and `?sso_error=` is not reflected.
- `/_next/image` with an outside host answered 400. A cross-origin `OPTIONS` got no
  `Access-Control-Allow-Origin`.
- The Stripe webhook answered 400 with no signature and with a bad one.
- Secrets scan of tracked files and git history: clean (only fake database addresses in two tests).
- `npm audit --omit=dev`: 7 moderate (a tooling chain through `drizzle-kit`, and `uuid` through
  `@measured/puck`), none high.

One gap found and fixed: an editor could change a service's deposit, and so what every client pays
(PR #380).

## Re-running the checks

```powershell
npm test
npm run lint
npx tsc --noEmit
npm audit --omit=dev
```

For a live probe, request a studio write route without a cookie and expect 401, for example
`Invoke-WebRequest -Method Post https://www.tynnellhollinsphotography.com/api/builder/save`.
