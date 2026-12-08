'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { loadJson } from '@/app/lib/loadList'
import { privateOnlyPhotoIds } from '@/app/lib/galleryVisibility'
import { toLibraryPhoto, type LibraryPhoto } from './libraryPhoto'

// The side panel for one photo: the words and choices visitors see, and Delete.

const CATEGORIES = [
  ['weddings', 'Weddings'],
  ['portraits', 'Portraits'],
  ['families', 'Families'],
  ['couples', 'Couples'],
  ['brands', 'Brands'],
]

type Gallery = Parameters<typeof privateOnlyPhotoIds>[0][number]

async function refusal(res: Response, fallback: string) {
  const body = (await res.json().catch(() => null)) as { errors?: { message?: string }[] } | null
  return body?.errors?.[0]?.message ?? fallback
}

export function PhotoDetails({ photo, onSaved, onDeleted, onClose }: {
  photo: LibraryPhoto
  onSaved: (photo: LibraryPhoto) => void
  onDeleted: (id: number) => void
  onClose: () => void
}) {
  const [alt, setAlt] = useState(photo.alt)
  const [caption, setCaption] = useState(photo.caption)
  const [category, setCategory] = useState(photo.category ?? '')
  const [featured, setFeatured] = useState(photo.featured)
  const [busy, setBusy] = useState<'' | 'saving' | 'deleting'>('')
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [privacy, setPrivacy] = useState<'public' | 'client' | 'unknown'>('public')
  const panelRef = useRef<HTMLDivElement>(null)

  const changed = alt !== photo.alt || caption !== photo.caption || category !== (photo.category ?? '') || featured !== photo.featured

  const close = useCallback(() => {
    // Stay until the save or delete is answered, so the answer is seen.
    if (busy) return
    if (changed && !window.confirm('Close without saving your changes?')) return
    onClose()
  }, [busy, changed, onClose])

  useEffect(() => {
    // Closing puts the keyboard back on the photo it was opened from.
    const opener = document.activeElement as HTMLElement | null
    panelRef.current?.focus()
    return () => opener?.focus()
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [close])

  useEffect(() => {
    let current = true
    loadJson<{ docs?: Gallery[] }>('/api/galleries?depth=0&limit=0&pagination=false')
      .then((data) => { if (current && privateOnlyPhotoIds(data.docs ?? []).includes(photo.id)) setPrivacy('client') })
      .catch(() => { if (current) setPrivacy('unknown') })
    return () => { current = false }
  }, [photo.id])

  const edit = <T,>(set: (value: T) => void) => (value: T) => {
    set(value)
    setSaved(false)
  }

  const save = async () => {
    setBusy('saving')
    setError('')
    setSaved(false)
    try {
      const res = await fetch(`/api/photos/${photo.id}?depth=0`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ alt, caption, category: category || null, featured }),
      })
      if (!res.ok) {
        setError(await refusal(res, 'Could not save. Try again.'))
        return
      }
      const { doc } = (await res.json()) as { doc: Parameters<typeof toLibraryPhoto>[0] }
      // Show what was kept: the site fills a cleared description back in from the file name.
      const kept = toLibraryPhoto(doc)
      setAlt(kept.alt)
      setCaption(kept.caption)
      setCategory(kept.category ?? '')
      setFeatured(kept.featured)
      onSaved({ ...photo, alt: kept.alt, caption: kept.caption, category: kept.category, featured: kept.featured })
      setSaved(true)
    } catch {
      setError('Could not save. Check your connection and try again.')
    } finally {
      setBusy('')
    }
  }

  const remove = async () => {
    if (!window.confirm(`Delete ${photo.filename ?? 'this photo'}? This cannot be undone.`)) return
    setBusy('deleting')
    setError('')
    try {
      const res = await fetch(`/api/photos/${photo.id}`, { method: 'DELETE', credentials: 'include' })
      if (!res.ok) {
        setError(await refusal(res, 'Could not delete the photo. Try again.'))
        return
      }
      onDeleted(photo.id)
    } catch {
      setError('Could not delete the photo. Check your connection and try again.')
    } finally {
      setBusy('')
    }
  }

  return (
    <>
      <div onClick={close} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.6)' }} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Photo details"
        tabIndex={-1}
        style={{
          position: 'fixed', top: 0, right: 0, bottom: 0, zIndex: 61, width: 'min(400px, 100vw)', boxSizing: 'border-box',
          overflowY: 'auto', background: '#161616', color: '#e6e1de', borderLeft: '1px solid #2a2a2a', padding: 20, outline: 'none',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
          <h2 style={{ margin: 0, flex: 1, fontSize: 14, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {photo.filename}
          </h2>
          <button type="button" onClick={close} style={quiet}>Close</button>
        </div>

        {photo.cardUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo.cardUrl} alt="" draggable={false} style={{ display: 'block', width: '100%', borderRadius: 6 }} />
        )}
        {photo.width && photo.height ? <p style={hint}>{photo.width} x {photo.height}</p> : null}

        <fieldset disabled={busy !== ''} style={{ border: 'none', margin: 0, padding: 0, minWidth: 0 }}>
        <label style={label}>
          Alt text
          <textarea rows={3} value={alt} onChange={(e) => edit(setAlt)(e.target.value)} style={field} />
        </label>
        <p style={hint}>Say what is in the photo. It is read aloud to visitors who cannot see it, and search engines use it.</p>

        <label style={label}>
          Caption
          <input type="text" value={caption} onChange={(e) => edit(setCaption)(e.target.value)} style={field} />
        </label>
        <p style={hint}>Optional. Visitors see it with the photo.</p>

        <label style={label}>
          Category
          <select value={category} onChange={(e) => edit(setCategory)(e.target.value)} style={field}>
            <option value="">None</option>
            {CATEGORIES.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>
        <p style={hint}>{privacy === 'client' ? 'While it is only in a private gallery, a category does not put it on your portfolio.' : 'A category puts the photo on your portfolio.'}</p>

        <label style={{ ...label, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={featured} onChange={(e) => edit(setFeatured)(e.target.checked)} />
          Feature this photo
        </label>
        <p style={hint}>Featured photos appear in the row of photos at the bottom of your pages. Up to six are shown.</p>
        </fieldset>

        {privacy === 'client' && (
          <p style={warning}>This photo is only in a private gallery (password protected, draft or expired). Featuring it lets every visitor see it.</p>
        )}
        {privacy === 'unknown' && (
          <p style={warning}>Could not check whether this photo is in a private gallery. Be sure before featuring it.</p>
        )}

        {error && <p role="alert" style={{ ...warning, color: '#fca5a5', borderColor: '#7f1d1d' }}>{error}</p>}

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 20 }}>
          <button
            type="button"
            onClick={save}
            disabled={busy !== '' || !changed}
            style={{ ...quiet, background: '#2dd4bf', borderColor: '#2dd4bf', color: '#000', fontWeight: 600, opacity: busy !== '' || !changed ? 0.5 : 1 }}
          >
            {busy === 'saving' ? 'Saving...' : 'Save'}
          </button>
          <span role="status" style={{ fontSize: 12, color: '#86efac' }}>{saved && !changed ? 'Saved' : ''}</span>
          <button type="button" onClick={remove} disabled={busy !== ''} style={{ ...quiet, marginLeft: 'auto', color: '#fca5a5' }}>
            {busy === 'deleting' ? 'Deleting...' : 'Delete photo'}
          </button>
        </div>
      </div>
    </>
  )
}

const label: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6, marginTop: 16, fontSize: 12, fontWeight: 600, color: '#e6e1de' }
const field: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: '8px 10px', borderRadius: 6, border: '1px solid #2a2a2a',
  background: '#1a1a1a', color: '#e6e1de', fontFamily: 'inherit', fontSize: 13, fontWeight: 400, resize: 'vertical',
}
const hint: React.CSSProperties = { margin: '6px 0 0', fontSize: 11, lineHeight: 1.5, color: '#9b9a9a' }
const warning: React.CSSProperties = { margin: '12px 0 0', padding: '8px 10px', borderRadius: 6, border: '1px solid #78350f', color: '#fcd34d', fontSize: 12, lineHeight: 1.5 }
const quiet: React.CSSProperties = {
  padding: '7px 16px', borderRadius: 6, border: '1px solid #333', background: 'transparent',
  color: '#e6e1de', fontFamily: 'inherit', fontSize: 12, cursor: 'pointer',
}
