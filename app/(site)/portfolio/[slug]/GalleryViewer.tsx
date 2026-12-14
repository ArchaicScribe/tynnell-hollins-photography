'use client'
import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { ProtectedImage } from '@/app/components/ProtectedImage/ProtectedImage'
import styles from './page.module.css'
import favStyles from './favorites.module.css'
import { useFavorites } from './useFavorites'
import { useSwipe, wrapTab } from '@/app/lib/lightbox'
import { FavoriteHeart, FavoritesBar, FavoritesSignIn } from './FavoritesUI'
import { useDownloadLimit, type DownloadsProp } from './useDownloadLimit'
import { DownloadNotice, DownloadsBar, LightboxDownloadNote, PhotoDownloadButton } from './DownloadUI'

export type LightboxPhoto = {
  id: string | number
  thumbUrl: string | null
  fullUrl: string | null
  alt: string | null
  caption: string | null
}

type Props = {
  photos: LightboxPhoto[]
  taped: boolean
  // Present only when the gallery has client favorites turned on (TYN-13).
  favorites?: { slug: string }
  // Present only when the gallery has downloads turned on (TYN-11).
  downloads?: DownloadsProp
}

const NAV_BTN: React.CSSProperties = {
  position: 'absolute',
  top: '50%',
  transform: 'translateY(-50%)',
  background: 'rgba(255,255,255,0.07)',
  border: '1px solid rgba(255,255,255,0.14)',
  color: '#d6d1ce',
  width: 48,
  height: 48,
  borderRadius: '50%',
  cursor: 'pointer',
  fontSize: '1.1rem',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1,
  backdropFilter: 'blur(4px)',
  transition: 'background 0.15s',
}

export function GalleryViewer({ photos: allPhotos, taped, favorites, downloads }: Props) {
  const limit = useDownloadLimit(downloads)
  const fav = useFavorites(favorites?.slug ?? null)
  const [onlyFavorites, setOnlyFavorites] = useState(false)
  // With no list there are no favorites to narrow to ("Not you?", or the list
  // was deleted), and the bar has no button to widen the view again, so the
  // filter is switched off rather than left showing an empty gallery.
  if (onlyFavorites && fav.list === null) setOnlyFavorites(false)
  // Everything below (grid, lightbox, arrow keys) works on the photos
  // currently shown, so "Show favorites" also narrows the lightbox.
  const photos = fav.enabled && onlyFavorites
    ? allPhotos.filter(p => fav.isFavorite(Number(p.id)))
    : allPhotos
  // A photo's place in the full gallery, so its name stays the same when the
  // grid is narrowed to favorites.
  const positions = useMemo(() => new Map(allPhotos.map((p, i) => [p, i + 1])), [allPhotos])
  const positionOf = (photo: LightboxPhoto) => positions.get(photo) ?? 0
  const askingForName = fav.askingFor !== null
  // Read by the lightbox key handler. A ref, so opening the prompt does not
  // tear the handler down (which would also unlock page scrolling).
  const askingForNameRef = useRef(false)
  askingForNameRef.current = askingForName

  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null)
  const [imgLoading, setImgLoading] = useState(false)
  // The photo that failed to load, so the viewer can say so instead of spinning.
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)

  const close = useCallback(() => setLightboxIdx(null), [])
  // With one photo showing there is nowhere to move to. Marking the image as
  // loading anyway would blank it for good: the same image never loads twice.
  const prev = useCallback(() => { if (photos.length < 2) return; setImgLoading(true); setLightboxIdx(i => i !== null ? (i - 1 + photos.length) % photos.length : null) }, [photos.length])
  const next = useCallback(() => { if (photos.length < 2) return; setImgLoading(true); setLightboxIdx(i => i !== null ? (i + 1) % photos.length : null) }, [photos.length])

  const open = useCallback((i: number) => {
    previousFocusRef.current = document.activeElement as HTMLElement
    setImgLoading(true)
    setLightboxIdx(i)
  }, [])

  const swipe = useSwipe(prev, next)

  useEffect(() => {
    if (lightboxIdx !== null) {
      closeBtnRef.current?.focus()
    } else {
      previousFocusRef.current?.focus()
    }
  }, [lightboxIdx])

  // Un-hearting the open photo while only favorites are shown takes it out
  // from under the lightbox: step back to the last photo, or close.
  useEffect(() => {
    if (lightboxIdx === null || lightboxIdx < photos.length) return
    setLightboxIdx(photos.length > 0 ? photos.length - 1 : null)
  }, [lightboxIdx, photos.length])

  useEffect(() => {
    if (lightboxIdx === null) return
    const handler = (e: KeyboardEvent) => {
      // The name and email prompt sits on top of the lightbox and handles
      // its own keys while it is open.
      if (askingForNameRef.current) return
      if (e.key === 'Escape') { close(); return }
      if (e.key === 'ArrowLeft') { prev(); return }
      if (e.key === 'ArrowRight') { next(); return }
      if (e.key === 'Tab') wrapTab(e, dialogRef.current)
    }
    window.addEventListener('keydown', handler)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', handler)
      document.body.style.overflow = ''
    }
  }, [lightboxIdx, close, prev, next])

  useEffect(() => {
    if (lightboxIdx === null || photos.length < 2) return
    const adjacentIdxs = [
      (lightboxIdx + 1) % photos.length,
      (lightboxIdx - 1 + photos.length) % photos.length,
    ]
    adjacentIdxs.forEach(i => {
      const url = photos[i]?.fullUrl ?? photos[i]?.thumbUrl
      if (url) { const img = new window.Image(); img.src = url }
    })
  }, [lightboxIdx, photos])

  if (allPhotos.length === 0) {
    return <p className={styles.empty}>Photos coming soon.</p>
  }

  const current = lightboxIdx !== null ? photos[lightboxIdx] ?? null : null
  const currentSrc = current?.fullUrl ?? current?.thumbUrl ?? ''

  return (
    <>
      {limit.enabled && <DownloadsBar downloads={limit} />}
      {fav.enabled && (
        <FavoritesBar
          favorites={fav}
          onlyFavorites={onlyFavorites}
          onToggleOnlyFavorites={() => setOnlyFavorites(v => !v)}
        />
      )}
      {fav.enabled && onlyFavorites && photos.length === 0 && (
        <p className={favStyles.noFavorites}>No favorites yet. Show all photos to choose some.</p>
      )}
      <div className={`${styles.grid}${taped ? ` ${styles.gridTaped}` : ''}`}>
        {photos.map((photo, i) => {
          if (!photo.thumbUrl) return null
          const position = positionOf(photo)
          const slot = (
            <div
              className={styles.imageSlot}
              style={{ cursor: 'zoom-in' }}
              role="button"
              tabIndex={0}
              aria-label={`Open photo ${position}${photo.alt ? `: ${photo.alt}` : ''}`}
              onClick={() => open(i)}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(i) } }}
            >
              <ProtectedImage
                src={photo.thumbUrl}
                alt={photo.alt ?? ''}
                fill
                sizes="(max-width: 480px) 100vw, (max-width: 768px) 50vw, 33vw"
                className={styles.photo}
              />
            </div>
          )
          // The buttons are siblings of the photo, not children: the photo is
          // itself a button, and buttons cannot be nested.
          const image = fav.enabled || limit.enabled ? (
            <div className={favStyles.heartSlot}>
              {slot}
              {limit.enabled && <PhotoDownloadButton downloads={limit} photoId={Number(photo.id)} position={position} />}
              {fav.enabled && <FavoriteHeart favorites={fav} photoId={Number(photo.id)} position={position} />}
            </div>
          ) : slot
          return (
            <div
              key={String(photo.id)}
              className={`${styles.imageWrapper}${taped ? ` ${styles.tapedTilt}` : ''}`}
            >
              {taped ? <div className={styles.tapedMat}>{image}</div> : image}
              {photo.caption && <p className={styles.caption}>{photo.caption}</p>}
            </div>
          )
        })}
      </div>

      {current !== null && lightboxIdx !== null && (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Photo ${lightboxIdx + 1} of ${photos.length}`}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(0,0,0,0.96)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
          onClick={close}
          {...swipe}
        >
          {photos.length > 1 && (
            <button
              type="button"
              onClick={e => { e.stopPropagation(); prev() }}
              aria-label="Previous photo"
              style={{ ...NAV_BTN, left: '1rem' }}
            >
              &#8592;
            </button>
          )}

          {/* Spinner - sibling of image so it stays centered in the flex overlay regardless of image dimensions */}
          {imgLoading && (
            <div aria-label="Loading image" style={{ position: 'absolute', pointerEvents: 'none' }}>
              <div style={{ width: 32, height: 32, border: '2px solid rgba(214,209,206,0.2)', borderTopColor: '#d6d1ce', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
              <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
            </div>
          )}

          {!imgLoading && failedSrc === currentSrc && (
            <p role="alert" style={{ position: 'absolute', color: '#d6d1ce', fontFamily: 'var(--font-body)', fontSize: '0.85rem', textAlign: 'center', padding: '0 2rem', pointerEvents: 'none' }}>
              This photo could not be loaded.
            </p>
          )}

          {/* Photo - stop click from propagating to the close overlay */}
          <div
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', maxWidth: '90vw', maxHeight: '90vh' }}
            onClick={e => e.stopPropagation()}
          >
            <ProtectedImage
              src={currentSrc}
              alt={current.alt ?? ''}
              width={1600}
              height={1200}
              onLoad={() => { setImgLoading(false); setFailedSrc(null) }}
              onError={() => { setImgLoading(false); setFailedSrc(currentSrc) }}
              style={{ width: 'auto', height: 'auto', maxWidth: '90vw', maxHeight: '85vh', objectFit: 'contain', display: 'block', userSelect: 'none', opacity: imgLoading || failedSrc === currentSrc ? 0 : 1, transition: 'opacity 0.2s' }}
            />
          </div>

          {photos.length > 1 && (
            <button
              type="button"
              onClick={e => { e.stopPropagation(); next() }}
              aria-label="Next photo"
              style={{ ...NAV_BTN, right: '1rem' }}
            >
              &#8594;
            </button>
          )}

          {limit.enabled && (
            <PhotoDownloadButton downloads={limit} photoId={Number(current.id)} position={positionOf(current)} variant="lightbox" />
          )}
          {limit.enabled && (
            <LightboxDownloadNote downloads={limit} photoId={Number(current.id)} />
          )}

          {fav.enabled && (
            <FavoriteHeart favorites={fav} photoId={Number(current.id)} position={positionOf(current)} variant="lightbox" />
          )}

          <button
            ref={closeBtnRef}
            type="button"
            onClick={close}
            aria-label="Close lightbox"
            style={{
              position: 'absolute',
              top: '1rem',
              right: '1rem',
              background: 'rgba(255,255,255,0.07)',
              border: '1px solid rgba(255,255,255,0.14)',
              color: '#d6d1ce',
              width: 40,
              height: 40,
              borderRadius: '50%',
              cursor: 'pointer',
              fontSize: '1.4rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backdropFilter: 'blur(4px)',
            }}
          >
            &times;
          </button>

          <div
            style={{
              position: 'absolute',
              bottom: '1.5rem',
              left: '50%',
              transform: 'translateX(-50%)',
              textAlign: 'center',
              pointerEvents: 'none',
              minWidth: 0,
              maxWidth: '80vw',
            }}
          >
            {current.caption && (
              <p style={{ color: 'rgba(214,209,206,0.8)', fontFamily: 'var(--font-body)', fontSize: '0.75rem', letterSpacing: '0.08em', marginBottom: '0.4rem', margin: '0 0 0.4rem' }}>
                {current.caption}
              </p>
            )}
            <p style={{ color: 'rgba(155,154,154,0.6)', fontFamily: 'var(--font-body)', fontSize: '0.62rem', letterSpacing: '0.14em', textTransform: 'uppercase', margin: 0 }}>
              {lightboxIdx + 1} / {photos.length}
            </p>
          </div>
        </div>
      )}

      {limit.enabled && current === null && <DownloadNotice downloads={limit} />}

      {askingForName && <FavoritesSignIn favorites={fav} />}
    </>
  )
}
