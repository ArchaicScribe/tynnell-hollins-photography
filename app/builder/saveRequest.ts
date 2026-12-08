// For builder requests that change something. A failure must be told, not swallowed: an
// expired sign-in used to look exactly like a successful save.

const SIGNED_OUT = 'You have been signed out. Sign in again, then retry.'
const OFFLINE = 'Could not reach the server. Check your connection and try again.'
const FAILED = 'That did not save. Please try again.'

async function reason(res: Response): Promise<string> {
  if (res.status === 401) return SIGNED_OUT
  // Our routes answer { error }, Payload's own API answers { errors: [{ message }] }.
  const body = (await res.json().catch(() => null)) as { error?: string; errors?: { message?: string }[] } | null
  return body?.error ?? body?.errors?.[0]?.message ?? FAILED
}

/** Sends the request. Returns null when it worked, otherwise what to tell the person. */
export async function saveRequest(url: string, init: RequestInit): Promise<string | null> {
  try {
    const res = await fetch(url, { credentials: 'include', ...init })
    return res.ok ? null : await reason(res)
  } catch {
    return OFFLINE
  }
}

type DraftPage = { id: string | number; title?: string; published?: boolean; draftContent?: unknown }

/**
 * Publishes every saved draft and every page that is not live. Reads fresh pages, since the
 * list on screen is loaded without the draft field. `approve` is asked about the two groups
 * separately, so a page taken offline stays there while other changes go live. Returns null
 * when nothing went wrong.
 */
export async function publishAllPages(
  approve?: (titles: string[], kind: 'changes' | 'offline') => boolean,
): Promise<string | null> {
  let pages: DraftPage[]
  try {
    const res = await fetch('/api/pages?limit=100&depth=0', { credentials: 'include' })
    if (!res.ok) return await reason(res)
    pages = ((await res.json()) as { docs?: DraftPage[] }).docs ?? []
  } catch {
    return OFFLINE
  }

  const agreed = (group: DraftPage[], kind: 'changes' | 'offline') =>
    group.length > 0 && (!approve || approve(group.map((page) => page.title ?? `page ${page.id}`), kind)) ? group : []
  const waiting = [
    ...agreed(pages.filter((page) => page.published && page.draftContent != null), 'changes'),
    ...agreed(pages.filter((page) => !page.published), 'offline'),
  ]
  if (waiting.length === 0) return null

  const results = await Promise.all(
    waiting.map(async (page) => ({
      page,
      problem: await saveRequest(`/api/pages/${page.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          page.draftContent != null ? { published: true, content: page.draftContent, draftContent: null } : { published: true },
        ),
      }),
    })),
  )
  const failed = results.filter((r) => r.problem)
  if (failed.length === 0) return null
  return `Not published: ${failed.map((r) => r.page.title ?? `page ${r.page.id}`).join(', ')}. ${failed[0].problem}`
}
