'use client'
import type { DownloadLimit } from './useDownloadLimit'
import favStyles from './favorites.module.css'
import styles from './downloads.module.css'

// The pieces of photo downloads (TYN-11) drawn on the gallery page: the button on each photo and,
// where there is a limit, the count above the grid. They share the look of the favorite heart and its bar.

type ButtonProps = {
  downloads: DownloadLimit
  photoId: number
  // 1-based position, so each button has its own name for screen readers.
  position: number
  variant?: 'tile' | 'lightbox'
}

export function PhotoDownloadButton({ downloads, photoId, position, variant = 'tile' }: ButtonProps) {
  const blocked = !downloads.canSave(photoId)
  return (
    <button
      type="button"
      className={`${favStyles.heart} ${variant === 'lightbox' ? styles.lightbox : styles.tile}`}
      aria-label={`Download photo ${position}${blocked ? ` (limit of ${downloads.limit} reached)` : ''}`}
      title={blocked ? `You've used your ${downloads.limit} downloads.` : 'Download'}
      // aria-disabled, not disabled: a disabled button cannot be focused, so keyboard and screen
      // reader users would never learn why it is off.
      aria-disabled={blocked || undefined}
      aria-busy={downloads.saving === photoId || undefined}
      onClick={e => { e.stopPropagation(); void downloads.save(photoId) }}
    >
      <svg width="16" height="16" viewBox="0 0 14 14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M7 1v8M4 6l3 3 3-3M2 12h10" />
      </svg>
    </button>
  )
}

function AskForMore({ email }: { email: string }) {
  return (
    <>
      For more, write to <a href={`mailto:${email}`} className={favStyles.linkBtn}>{email}</a>.
    </>
  )
}

// The full-screen view covers the bar above the grid, so it says these things itself.
export function LightboxDownloadNote({ downloads, photoId }: { downloads: DownloadLimit; photoId: number }) {
  const blocked = !downloads.canSave(photoId)
  if (!downloads.error && downloads.saving === null && !blocked && !downloads.refused) return null
  return (
    <div className={styles.note} onClick={e => e.stopPropagation()}>
      {downloads.error ? (
        <p role="alert">{downloads.error}</p>
      ) : downloads.saving !== null ? (
        <p role="status">Downloading...</p>
      ) : (
        <p>You have used your {downloads.limit} {downloads.limit === 1 ? 'download' : 'downloads'}. <AskForMore email={downloads.studioEmail} /></p>
      )}
    </div>
  )
}

// A download turned down or gone wrong, said where the client is: the bar above the grid may be
// far off screen.
export function DownloadNotice({ downloads }: { downloads: DownloadLimit }) {
  if (!downloads.error && !downloads.refused) return null
  return (
    <div className={styles.notice}>
      <p role="alert">
        {downloads.error || (
          <>You have used your {downloads.limit} {downloads.limit === 1 ? 'download' : 'downloads'}. <AskForMore email={downloads.studioEmail} /></>
        )}
      </p>
      <button type="button" className={styles.close} onClick={downloads.dismiss}>Close</button>
    </div>
  )
}

export function DownloadsBar({ downloads }: { downloads: DownloadLimit }) {
  return (
    <div className={favStyles.bar}>
      {downloads.limit !== null && <p className={favStyles.count} role="status">{downloads.count} of {downloads.limit} downloads used</p>}
      <p className={favStyles.hint}>
        {downloads.saving !== null ? (
          'Downloading...'
        ) : downloads.atLimit ? (
          <>
            Photos you have already downloaded can be saved again. <AskForMore email={downloads.studioEmail} />
          </>
        ) : (
          'Use the arrow on a photo to download it.'
        )}
      </p>
    </div>
  )
}
