import { useEffect, useState } from 'react'
import type { SiteTheme } from '@/app/lib/siteTheme'
import { saveRequest } from './saveRequest'

// The design being edited, shared by /design and the builder's Design tab.
//
// Publishing sends only what differs from the last published copy known here, so a screen
// opened earlier (or in another tab) does not put old settings back. A change made while a
// publish is on its way stays unpublished.
export function useDesignDraft(initialTheme: SiteTheme) {
  const [theme, setTheme] = useState(initialTheme)
  const [published, setPublished] = useState(initialTheme)
  const [saving, setSaving] = useState(false)
  const [sentOnce, setSentOnce] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const changes = Object.fromEntries(
    (Object.keys(theme) as (keyof SiteTheme)[]).filter((key) => theme[key] !== published[key]).map((key) => [key, theme[key]]),
  ) as Partial<SiteTheme>
  const dirty = Object.keys(changes).length > 0

  const set = <K extends keyof SiteTheme>(key: K, value: SiteTheme[K]) => {
    setSentOnce(false)
    setTheme((t) => ({ ...t, [key]: value }))
  }

  /** Publishes the changes. Returns what was sent, or what to tell the person if it failed. */
  const publish = async (): Promise<{ sent: Partial<SiteTheme> } | { problem: string }> => {
    setProblem(null)
    if (!dirty) {
      setSentOnce(true)
      return { sent: {} }
    }
    setSaving(true)
    const failed = await saveRequest('/api/design/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(changes),
    })
    setSaving(false)
    if (failed) {
      setProblem(failed)
      return { problem: failed }
    }
    setPublished((p) => ({ ...p, ...changes }))
    setSentOnce(true)
    return { sent: changes }
  }

  // Closing the tab or following a link to another editor would drop the draft.
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  return { theme, set, publish, saving, problem, dirty, published: sentOnce && !dirty }
}
