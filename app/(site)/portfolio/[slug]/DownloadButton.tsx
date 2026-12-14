'use client'
import { useRef, useState } from 'react'
import { zipSync } from 'fflate'
import { collectDownloads, splitIntoParts, type DownloadPhoto } from './collectDownloads'
import { DOWNLOADED_EVENT } from './useDownloadLimit'

type Props = {
  gallerySlug: string
  galleryTitle: string
  photos: DownloadPhoto[]
}

export function DownloadAllButton({ gallerySlug, galleryTitle, photos }: Props) {
  const [state, setState] = useState<'idle' | 'downloading' | 'zipping' | 'done'>('idle')
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)
  // A large gallery is saved as several files, one press each.
  const [part, setPart] = useState(0)
  const [note, setNote] = useState<string | null>(null)
  const lastZip = useRef<string | null>(null)
  const retrying = useRef<number | null>(null)
  const parts = splitIntoParts(photos)
  const fileCount = parts.length

  const handleDownload = async () => {
    if (state !== 'idle') return
    setState('downloading')
    setProgress(0)
    setError(null)
    setNote(null)
    // The last file is let go only now: Safari can lose a download released straight away.
    if (lastZip.current) URL.revokeObjectURL(lastZip.current)
    lastZip.current = null

    try {
      const { files, counted, failed, unauthorized } = await collectDownloads(parts[part], gallerySlug, setProgress)

      // Never hand the visitor an empty zip: say what went wrong instead.
      if (unauthorized) {
        setError('Your access to this gallery has expired. Reload the page and enter the password again.')
        setState('idle')
        return
      }
      if (Object.keys(files).length === 0) {
        setError('The photos could not be downloaded. Please try again, or contact us if it keeps happening.')
        setState('idle')
        return
      }

      setState('zipping')
      // STORE compression level (0) so we don't re-compress already-compressed JPEGs.
      const zipped = zipSync(files, { level: 0 })

      const blob = new Blob([zipped], { type: 'application/zip' })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      lastZip.current = link.href
      const name = galleryTitle.replace(/[^a-z0-9]+/gi, '-')
      link.download = fileCount > 1 ? `${name}-${part + 1}-of-${fileCount}.zip` : `${name}.zip`
      link.click()
      window.dispatchEvent(new CustomEvent(DOWNLOADED_EVENT, { detail: counted }))
      if (failed > 0) {
        setError(`${failed} of ${parts[part].length} photos could not be downloaded and are missing from the zip.`)
      }
      if (fileCount > 1) {
        const last = part + 1 === fileCount
        // A file with photos missing is offered once more, so a dropped connection can be made up.
        // Only once: a photo that can never be fetched must not block the files after it.
        if (failed > 0 && retrying.current !== part) {
          retrying.current = part
          setNote(`Press again to retry file ${part + 1} of ${fileCount}.`)
        } else {
          retrying.current = null
          setNote(last ? `All ${fileCount} files saved.` : `Saved file ${part + 1} of ${fileCount}. Press again for the next one.`)
          setPart(last ? 0 : part + 1)
        }
      }
      setState('idle')
    } catch {
      setError('Something went wrong creating the download. Please try again.')
      setState('idle')
    }
  }
  const total = photos.length
  const label =
    state === 'downloading' ? `Downloading (${progress}/${parts[part].length})...` :
    state === 'zipping' ? 'Creating zip...' :
    fileCount === 1 ? `Download All (${total})` :
    part === 0 ? `Download All (${total}) in ${fileCount} files` :
    `Download file ${part + 1} of ${fileCount}`

  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.4rem' }}>
      <button
        onClick={handleDownload}
        disabled={state !== 'idle'}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.6rem 1.25rem',
          background: 'transparent',
          border: '1px solid var(--color-detail)',
          borderRadius: '4px',
          color: 'var(--color-heading)',
          fontSize: '0.82rem',
          fontFamily: 'var(--font-body)',
          letterSpacing: '0.04em',
          cursor: state === 'idle' ? 'pointer' : 'default',
          opacity: state === 'idle' ? 1 : 0.6,
          transition: 'border-color 0.15s, opacity 0.15s',
        }}
      >
        {state === 'idle' && (
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            <path d="M7 1v8M4 6l3 3 3-3M2 11h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        )}
        {label}
      </button>
      {note && (
        <span role="status" style={{ maxWidth: '22rem', textAlign: 'right', fontSize: '0.78rem', fontFamily: 'var(--font-body)', color: 'var(--color-heading)' }}>
          {note}
        </span>
      )}
      {error && (
        <span role="alert" style={{ maxWidth: '22rem', textAlign: 'right', fontSize: '0.78rem', fontFamily: 'var(--font-body)', color: 'var(--color-heading)' }}>
          {error}
        </span>
      )}
    </span>
  )
}
