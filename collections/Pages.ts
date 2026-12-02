import type { CollectionBeforeChangeHook, CollectionConfig } from 'payload'
import { APIError } from 'payload'
import { revalidatePath } from 'next/cache'
import { validateSlug } from '@/app/lib/slug'

// Builder pages (TYN-216). Each row is one page composed in the visual builder.
// `content` holds the Puck document JSON. Managed via /builder, hidden from admin nav.
//
// Placement flags (TYN-226 / TYN-227):
// - `showInNav` adds the page to the public site menu (Navbar + mobile menu).
// - `isHomepage` makes the page render at "/" instead of the built-in home.
// - `promotedRoute` makes the page render at that real, hand-coded route instead
//   of its own hardcoded body (same idea as isHomepage, generalized to more
//   than one route so each new promotable page doesn't need its own boolean
//   field). Deliberately a separate field from isHomepage rather than folding
//   Home into its options - isHomepage already shipped and works, and Home's
//   check lives in a different file (app/(site)/page.tsx) than every other
//   promoted route would, so unifying them isn't worth the migration risk.
// 'portfolio/portraits', 'portfolio/family' and 'portfolio/weddings' used to be
// promotable too. They redirect permanently to the Portraits and Wedding
// photography builder pages now (app/constants/redirects.mjs), so promoting a
// page to one did nothing and they are no longer offered. Their values stay in
// the Postgres enum (nothing is promoted to them) because dropping enum values
// needs a migration for no benefit.
// 'services' and 'testimonials' promote via the LiveServices/LiveTestimonials
// blocks, live-bound to the real collections (not the static, manually-typed
// Services/Testimonials blocks already used on Home) - phase 4 of TYN-341.
// 'contact' - phase 5 - required ContactFormBlock to gain its own resolveData
// for the session-date min/max bounds first (see app/(site)/contact/page.tsx);
// the OOO banner is NOT part of the promoted content, it renders unconditionally
// above <Render> in both branches since it's time-sensitive server logic, not
// draggable page content.
// 'blog' - phase 6 - promotes via the LiveBlog block, which reuses
// BlogClient.tsx directly (already a self-contained client component with no
// server-only dependency, so no markup extraction was needed).
const PROMOTABLE_ROUTES = ['about', 'portfolio', 'services', 'testimonials', 'contact', 'blog'] as const

// Only one page may claim a given real route at a time - unlike isHomepage
// (which has no such guard and silently first-match-wins if ever duplicated),
// this makes a collision a clear save-time validation error instead of an
// undefined "whichever Payload returns first" race.
const preventDuplicatePromotion: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  const route = data.promotedRoute as string | undefined
  if (!route) return data
  if (originalDoc?.promotedRoute === route) return data
  const { docs } = await req.payload.find({
    collection: 'pages',
    where: { promotedRoute: { equals: route } },
    limit: 1,
    depth: 0,
  })
  const conflict = docs.find((d) => d.id !== originalDoc?.id)
  if (conflict) {
    throw new APIError(
      `"${conflict.title}" is already promoted to /${route}. Un-promote it first before promoting another page to the same route.`,
      400,
    )
  }
  return data
}

export const Pages: CollectionConfig = {
  slug: 'pages',
  labels: { singular: 'Site Page', plural: 'Site Pages' },
  admin: {
    useAsTitle: 'title',
    hidden: true,
  },
  hooks: {
    beforeChange: [preventDuplicatePromotion],
    afterChange: [
      ({ doc }) => {
        revalidatePath('/', 'layout')
        if (doc?.slug) revalidatePath(`/${doc.slug}`)
      },
    ],
    afterDelete: [
      ({ doc }) => {
        revalidatePath('/', 'layout')
        if (doc?.slug) revalidatePath(`/${doc.slug}`)
      },
    ],
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'slug', type: 'text', required: true, unique: true, validate: validateSlug },
    { name: 'content', type: 'json' },
    // Unpublished edits. "Save draft" and "Preview" write here; Publish copies
    // it into `content` (what the public site renders) and clears it. Null
    // means the page has no edits beyond what is live. Draft Mode preview
    // renders `draftContent ?? content` (see app/lib/builderPreview.ts).
    { name: 'draftContent', type: 'json' },
    { name: 'published', type: 'checkbox', defaultValue: false },
    { name: 'displayOrder', type: 'number' },
    { name: 'showInNav', type: 'checkbox', defaultValue: false },
    { name: 'isHomepage', type: 'checkbox', defaultValue: false },
    {
      name: 'promotedRoute',
      type: 'select',
      label: 'Replace a real page',
      admin: {
        description: 'Make this page render at one of your real site routes instead of its own URL. Only one page can be promoted to a given route at a time.',
      },
      options: PROMOTABLE_ROUTES.map((r) => ({ label: `/${r}`, value: r })),
    },
  ],
}
