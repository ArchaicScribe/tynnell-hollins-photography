'use client'
import { useState, useCallback, useEffect, useRef } from 'react'
import Link from 'next/link'
import { ProtectedImage } from '@/app/components/ProtectedImage/ProtectedImage'
import styles from './CategoryPhotoGrid.module.css'
import { usableAlt } from '@/app/lib/photoAlt'
import { useSwipe, wrapTab } from '@/app/lib/lightbox'

export type CategoryPhoto = {
  id: string
  title?: string | null
  alt?: string | null
  caption?: string | null
  imageUrl: string | null
  fullUrl: string | null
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
  backdropFilter: 'blur(4px)',
}

// Matches Pixieset's category grid: an initial batch with a plain "Load More"
// link to reveal the rest, rather than rendering the full (sometimes 100+
// photo) gallery in one long scroll.
const PAGE_SIZE = 12

export default function CategoryPhotoGrid({ photos }: { photos: CategoryPhoto[] }) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null)
  const [imgLoading, setImgLoading] = useState(false)
  // The photo that failed to load, so the viewer can say so instead of spinning.
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)

  const visiblePhotos = photos.slice(0, visibleCount)
  const hasMore = visibleCount < photos.length

  const closeLightbox = useCallback(() => setLightboxIdx(null), [])
  // With one photo there is nowhere to move to, and the same image never reports loading twice.
  const prevPhoto = useCallback(() => { if (visiblePhotos.length < 2) return; setImgLoading(true); setLightboxIdx(i => i !== null ? (i - 1 + visiblePhotos.length) % visiblePhotos.length : null) }, [visiblePhotos.length])
  const nextPhoto = useCallback(() => { if (visiblePhotos.length < 2) return; setImgLoading(true); setLightboxIdx(i => i !== null ? (i + 1) % visiblePhotos.length : null) }, [visiblePhotos.length])

  const openPhoto = useCallback((i: number) => {
    previousFocusRef.current = document.activeElement as HTMLElement
    setImgLoading(true)
    setLightboxIdx(i)
  }, [])

  useEffect(() => {
    if (lightboxIdx !== null) closeBtnRef.current?.focus()
    else previousFocusRef.current?.focus()
  }, [lightboxIdx])

  useEffect(() => {
    if (lightboxIdx === null) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeLightbox()
      else if (e.key === 'ArrowLeft') prevPhoto()
      else if (e.key === 'ArrowRight') nextPhoto()
      else if (e.key === 'Tab') wrapTab(e, dialogRef.current)
    }
    window.addEventListener('keydown', handler)
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', handler); document.body.style.overflow = '' }
  }, [lightboxIdx, closeLightbox, prevPhoto, nextPhoto])

  useEffect(() => {
    if (lightboxIdx === null || visiblePhotos.length < 2) return
    const adjacentIdxs = [(lightboxIdx + 1) % visiblePhotos.length, (lightboxIdx - 1 + visiblePhotos.length) % visiblePhotos.length]
    adjacentIdxs.forEach(i => {
      const url = visiblePhotos[i]?.fullUrl ?? visiblePhotos[i]?.imageUrl
      if (url) { const img = new window.Image(); img.src = url }
    })
  }, [lightboxIdx, visiblePhotos])

  const currentPhoto = lightboxIdx !== null ? visiblePhotos[lightboxIdx] : null
  const currentSrc = currentPhoto?.fullUrl ?? currentPhoto?.imageUrl ?? ''
  const swipe = useSwipe(prevPhoto, nextPhoto)

  if (!photos.length) {
    return (
      <div className={styles.emptySection}>
        <p className={styles.emptyEyebrow}>Coming Soon</p>
        <p className={styles.emptyHeading}>Photos on the Way</p>
        <p className={styles.emptyBody}>This gallery is being curated. Check back soon, or explore the full portfolio in the meantime.</p>
        <div className={styles.emptyActions}>
          <Link href="/portfolio" className={styles.emptyBtn}>View All Work</Link>
          <Link href="/contact" className={styles.emptyBtnSecondary}>Book a Session</Link>
        </div>
      </div>
    )
  }

  return (
    <>
      <div className={styles.grid}>
        {visiblePhotos.map((photo, i) =>
          photo.imageUrl ? (
            <div
              key={photo.id}
              className={styles.cell}
              role="button"
              tabIndex={0}
              aria-label={`View photo${usableAlt(photo.alt) ?? usableAlt(photo.title) ? `: ${usableAlt(photo.alt) ?? usableAlt(photo.title)}` : ''}`}
              onClick={() => openPhoto(i)}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPhoto(i) } }}
            >
              <ProtectedImage
                src={photo.imageUrl}
                alt={usableAlt(photo.alt) ?? usableAlt(photo.title) ?? ''}
                fill
                sizes="(max-width: 640px) 100vw, 50vw"
                className={styles.img}
              />
            </div>
          ) : null
        )}
      </div>

      {hasMore && (
        <div className={styles.loadMoreRow}>
          <button
            type="button"
            className={styles.loadMore}
            onClick={() => setVisibleCount(c => Math.min(c + PAGE_SIZE, photos.length))}
          >
            Load More
          </button>
        </div>
      )}

      {currentPhoto !== null && lightboxIdx !== null && (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Photo ${lightboxIdx + 1} of ${visiblePhotos.length}`}
          style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.96)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={closeLightbox}
          {...swipe}
        >
          {visiblePhotos.length > 1 && (
            <button type="button" onClick={e => { e.stopPropagation(); prevPhoto() }} aria-label="Previous photo" style={{ ...NAV_BTN, left: '1rem' }}>&#8592;</button>
          )}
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

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', maxWidth: '90vw', maxHeight: '90vh' }} onClick={e => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={currentSrc}
              alt={usableAlt(currentPhoto.alt) ?? usableAlt(currentPhoto.title) ?? ''}
              draggable={false}
              onLoad={() => { setImgLoading(false); setFailedSrc(null) }}
              onError={() => { setImgLoading(false); setFailedSrc(currentSrc) }}
              onContextMenu={e => e.preventDefault()}
              style={{ maxWidth: '90vw', maxHeight: '85vh', objectFit: 'contain', display: 'block', userSelect: 'none', opacity: imgLoading || failedSrc === currentSrc ? 0 : 1, transition: 'opacity 0.2s' }}
            />
          </div>
          {visiblePhotos.length > 1 && (
            <button type="button" onClick={e => { e.stopPropagation(); nextPhoto() }} aria-label="Next photo" style={{ ...NAV_BTN, right: '1rem' }}>&#8594;</button>
          )}
          <button
            ref={closeBtnRef}
            type="button"
            onClick={closeLightbox}
            aria-label="Close lightbox"
            style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'rgba(255,255,255,0.07)', border: '1px solid rgba(255,255,255,0.14)', color: '#d6d1ce', width: 40, height: 40, borderRadius: '50%', cursor: 'pointer', fontSize: '1.4rem', display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)' }}
          >
            &times;
          </button>
          <div style={{ position: 'absolute', bottom: '1.5rem', left: '50%', transform: 'translateX(-50%)', textAlign: 'center', maxWidth: '80vw' }}>
            {currentPhoto.caption && (
              <p style={{ color: 'rgba(214,209,206,0.8)', fontFamily: 'var(--font-body)', fontSize: '0.75rem', letterSpacing: '0.08em', margin: '0 0 0.4rem' }}>
                {currentPhoto.caption}
              </p>
            )}
            <p style={{ color: 'rgba(155,154,154,0.6)', fontFamily: 'var(--font-body)', fontSize: '0.62rem', letterSpacing: '0.14em', textTransform: 'uppercase', margin: 0, whiteSpace: 'nowrap' }}>
              {lightboxIdx + 1} / {visiblePhotos.length}
            </p>
          </div>
        </div>
      )}
    </>
  )
}
