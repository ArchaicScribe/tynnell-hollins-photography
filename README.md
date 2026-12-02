# Tynnell Hollins Photography

The website and studio tools for Tynnell Hollins Photography (tynnellhollinsphotography.com): a public portfolio and booking site, plus a custom studio for managing photos, galleries, pages, the blog and availability.

## Stack

Next.js 16 (App Router, TypeScript), Payload 3 embedded in the same app, Puck for the visual page builder, Neon Postgres, Cloudflare R2 for photos, Resend for email, Stripe for deposits, Upstash Redis for rate limits, Cloudflare Turnstile for bot checks, hosted on Vercel.

## Running it

```powershell
npm ci
.\dev.ps1          # or: npm run dev:secure (secrets come from 1Password)
```

The dev server runs on http://localhost:3000. Without 1Password, `npm run dev` works if `.env.local` holds placeholder values for the secrets (see the "Local dev secrets" note in CLAUDE.md).

```powershell
npm test           # unit and component tests (vitest)
npm run lint       # eslint
npx tsc --noEmit   # type check
```

## Branches and deploys

`main` is production. Work happens on `feature/NNNNNNN-short-slug` branches, goes through a pull request, and is synced down to `dev`, `qa` and `staging` after it merges. Vercel builds each push; database changes run from `scripts/migrate-db.mjs` as part of the production build.

## Where things are documented

`CLAUDE.md` is the working guide for this project: the rules that must not be broken, the architecture, the key files, the theme and design chain, the API routes, and the known traps. Read it before changing anything. `docs/` holds design notes and plans.
