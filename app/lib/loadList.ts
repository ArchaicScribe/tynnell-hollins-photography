// For studio screens that read lists. A refused request must be told apart from a list with
// nothing in it: an expired sign-in used to look like an empty studio.

const SIGNED_OUT = 'You have been signed out. Sign in again, then reload this page.'
const FAILED = "Couldn't load this list. Please try again."
const OFFLINE = "Couldn't load this list. Check your connection and try again."

class LoadProblem extends Error {}

/** Fetches JSON as the signed-in person. Throws when the answer is not a success. */
export async function loadJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { credentials: 'include' })
  if (!res.ok) throw new LoadProblem(res.status === 401 || res.status === 403 ? SIGNED_OUT : FAILED)
  return (await res.json()) as T
}

/** What to tell the person when loadJson throws. */
export function loadMessage(err: unknown): string {
  return err instanceof LoadProblem ? err.message : OFFLINE
}
