'use client'
import { useCallback, useEffect, useRef, useState } from 'react'

// Saving single photos from a gallery with downloads on (TYN-11). Where the gallery has a limit
// the server does the counting and refuses what is over; this keeps the number on screen and the
// buttons in step with it.

export type DownloadsProp = {
  slug: string
  // null: as many as the client likes.
  limit: number | null
  // Photos already downloaded from this gallery, by anyone who can open it.
  used: number[]
  studioEmail: string
  filenames: Record<number, string>
}

// Sent by Download All once it has saved, so the count here follows.
export const DOWNLOADED_EVENT = 'gallery-downloaded'

export type DownloadLimit = ReturnType<typeof useDownloadLimit>

// Pass undefined for a gallery with downloads off: the hook then does nothing.
export function useDownloadLimit(downloads: DownloadsProp | undefined) {
  const [saved, setSaved] = useState<number[]>(downloads?.used ?? [])
  // Set when the server refuses: the rest were used from somewhere this page has not heard about.
  const [full, setFull] = useState(false)
  const [error, setError] = useState('')
  // Set when a download was turned down for the limit, so the page can say why.
  const [refused, setRefused] = useState(false)
  const [saving, setSaving] = useState<number | null>(null)
  const lastUrl = useRef<string | null>(null)

  const limit = downloads?.limit ?? null
  const count = limit === null ? 0 : full ? limit : Math.min(saved.length, limit)
  const atLimit = limit !== null && count >= limit
  // Buttons are only held back for what this page knows. After a refusal it cannot tell which
  // photos another device saved, so it lets the server decide.
  const canSave = (photoId: number) => limit === null || saved.length < limit || saved.includes(photoId)

  const remember = useCallback((ids: number[]) => {
    setSaved(now => [...now, ...ids.filter(id => !now.includes(id))])
  }, [])

  useEffect(() => {
    const onSaved = (event: Event) => remember((event as CustomEvent<number[]>).detail)
    window.addEventListener(DOWNLOADED_EVENT, onSaved)
    return () => window.removeEventListener(DOWNLOADED_EVENT, onSaved)
  }, [remember])

  const save = async (photoId: number) => {
    if (!downloads || saving !== null) return
    if (!canSave(photoId)) {
      setRefused(true)
      return
    }
    setSaving(photoId)
    setError('')
    setRefused(false)
    try {
      const res = await fetch(`/api/photos/${photoId}/download?gallery=${encodeURIComponent(downloads.slug)}`)
      if (!res.ok) {
        if (res.status === 403 && (await res.text()) === 'Download limit reached') {
          setFull(true)
          setRefused(true)
        }
        else if (res.status === 401) setError('Your access to this gallery has expired. Reload the page and enter the password again.')
        else setError('That photo could not be downloaded. Please try again.')
        return
      }
      // The server has counted it by now, even if the transfer breaks off; asking again is free.
      if (res.headers.get('x-download-counted') !== 'no') remember([photoId])
      // The last one is let go only now: Safari can lose a download released straight away.
      if (lastUrl.current) URL.revokeObjectURL(lastUrl.current)
      lastUrl.current = URL.createObjectURL(await res.blob())
      const link = document.createElement('a')
      link.href = lastUrl.current
      link.download = downloads.filenames[photoId] ?? `photo-${photoId}.jpg`
      link.click()
    } catch {
      setError('That photo could not be downloaded. Please try again.')
    } finally {
      setSaving(null)
    }
  }

  const dismiss = () => {
    setError('')
    setRefused(false)
  }

  return { enabled: downloads !== undefined, limit, count, atLimit, canSave, save, saving, error, refused, dismiss, studioEmail: downloads?.studioEmail ?? '' }
}
