import { draftMode, headers } from 'next/headers'
import { getPayload } from 'payload'
import config from '@payload-config'
import type { Data } from '@measured/puck'
import { markNavHero } from '@/app/lib/navHero'
import { hidePlaceholders } from '@/app/builder/hidePlaceholders'
import { markPageHeading } from '@/app/lib/pageHeading'
import { photoDescriptions } from '@/app/lib/photoDescriptions'

// TYN-343: "View Page" in the Page Builder only ever showed the live,
// published version - there was no way to see draft/unpublished edits in
// context before hitting Publish. This checks Next.js Draft Mode, which
// /api/builder-preview turns on for an authenticated admin session. Every
// promoted-route page.tsx (and the custom-page catch-all) drops its
// `published: true` filter when preview mode is active, so the one page
// currently claiming that route/slug renders regardless of publish state -
// preventDuplicatePromotion (collections/Pages.ts) already guarantees at
// most one page can claim a given route, so this can't leak a different
// page's draft.
//
// The Draft Mode cookie stays in the browser after signing out, so the sign-in is checked too.
// Only in Draft Mode: reading the headers for visitors would stop public pages being cached.
export async function isPreviewMode(): Promise<boolean> {
  try {
    if (!(await draftMode()).isEnabled) return false
    const payload = await getPayload({ config })
    const { user } = await payload.auth({ headers: await headers() })
    return Boolean(user)
  } catch {
    return false
  }
}

const EMPTY: Data = { content: [], root: {} }

// The Puck document a builder page should render for this request. Visitors
// always get `content`, the published version, with any "[Placeholder]" words
// treated as blank (the launch guard, hidePlaceholders). In Draft Mode the
// page's unpublished `draftContent` wins when there is one and nothing is
// hidden, so Preview shows the edits that are not live yet.
export async function pageRenderData(page: { title?: string | null; content?: unknown; draftContent?: unknown }): Promise<Data> {
  const preview = await isPreviewMode()
  const doc = ((preview ? (page.draftContent ?? page.content) : page.content) as Data | null | undefined) ?? EMPTY
  const data = markPageHeading(markNavHero(preview ? doc : hidePlaceholders(doc, page.title)))
  const described = await photoDescriptions(data.content)
  if (Object.keys(described).length === 0) return data
  return { ...data, root: { ...data.root, props: { ...data.root?.props, photoDescriptions: described } } } as Data
}
