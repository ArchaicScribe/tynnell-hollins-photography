'use client'

import { Puck, useGetPuck, type Data } from '@measured/puck'
// no-external: puck.css @imports Inter from rsms.me, which the CSP blocks, and the
// blocked import fails the whole stylesheet chunk (ChunkLoadError).
import '@measured/puck/no-external.css'
import '../puck-theme.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { config } from '../puck.config'
import { BuilderOverlay } from '../BuilderOverlay'
import { DrawerItemClickToAdd } from '../DrawerItemClickToAdd'
import { editorSnapshot } from '../editorSnapshot'
import { saveRequest } from '../saveRequest'

// Per-page Puck editor (TYN-216). Saves the document for `slug` via the save
// API; Publish marks the page published so it renders at /{slug}. Puck's
// preview iframe is disabled so the save fetch keeps the session cookie.
//
// Robustness layer (TYN-228): tracks unsaved changes, warns before leaving
// with edits in flight, shows a plain-English status pill, and offers a short
// in-editor help panel for a non-technical user.
type SaveState = 'idle' | 'saving' | 'error' | 'saved'

// Puck's own sidebar-toggle icons occupy roughly the first 90px of the
// header row (2 icon buttons + header padding) - measured directly against
// the rendered header rather than guessed, so the back button sits right
// after them without overlapping.
const BACK_BUTTON_LEFT_OFFSET = 90 // px

export function EditorClient({
  slug,
  title,
  published,
  hasDraft,
  initialData,
  promotedRoute,
  themeCss,
}: {
  slug: string
  title: string
  published: boolean
  hasDraft: boolean
  initialData: Data
  promotedRoute: string | null
  // The site's colours and fonts for the canvas (see ../editorTheme.ts). Optional so the editor
  // still opens, in the default palette, without it.
  themeCss?: string
}) {
  // When this page replaces a real route (see collections/Pages.ts), it goes
  // live at that route, not at its own slug - "View Page" and the header path
  // must point there, or an editor clicking "View Page" on a promoted page
  // would land on the still-hardcoded original instead of their own edits.
  const publicPath = promotedRoute ? `/${promotedRoute}` : `/${slug}`
  // Compared via editorSnapshot, not raw JSON: Puck adds live `resolved*` data
  // and normalizes the root on load, which is not an edit.
  const savedJson = useRef<string>(editorSnapshot(initialData))
  // The canvas as of the latest onChange. A save sends a snapshot, and the
  // user can keep typing while it is in flight, so on success dirty is
  // recomputed against this rather than assumed clean.
  const latestJson = useRef<string>(savedJson.current)
  const [dirty, setDirty] = useState(false)
  const [isPublished, setIsPublished] = useState(published)
  // A draft is saved that is not live yet (`draftContent` on the page).
  const [hasUnpublished, setHasUnpublished] = useState(hasDraft)
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [saveProblem, setSaveProblem] = useState('')
  const [showHelp, setShowHelp] = useState(false)
  // Device-preview width (TYN-355 Phase 3). Puck's own `viewports` config
  // needs iframe.enabled: true, which this project can't use (the preview
  // iframe drops the session cookie on save - see the `iframe` prop below).
  // Rather than override Puck's `header`/`puck` layout keys to build a real
  // device frame (the documented, already-reverted `header` override attempt
  // shows how easily that breaks Puck's own CSS Grid sizing), this just
  // toggles a class on the outer wrapper and constrains the root dropzone's
  // width in puck-theme.css - it never touches Puck's component tree.
  const [previewWidth, setPreviewWidth] = useState<'full' | 'mobile'>('full')

  // Warn on tab close / reload while there are unsaved edits.
  useEffect(() => {
    if (!dirty) return
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])

  const onChange = useCallback((data: Data) => {
    latestJson.current = editorSnapshot(data)
    setDirty(latestJson.current !== savedJson.current)
  }, [])

  // True once the server has the document.
  const persist = async (data: Data, publish: boolean): Promise<boolean> => {
    setSaveState('saving')
    // An expired sign-in says so: trying again would never work.
    const problem = await saveRequest('/api/builder/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug, data, publish }),
    })
    if (problem) {
      setSaveProblem(problem)
      setSaveState('error')
      return false
    }
    savedJson.current = editorSnapshot(data)
    setDirty(latestJson.current !== savedJson.current)
    setHasUnpublished(!publish)
    if (publish) {
      setIsPublished(true)
      setSaveState('idle')
    } else {
      // Brief confirmation, then settle back to the steady status.
      setSaveState('saved')
      setTimeout(() => setSaveState((s) => (s === 'saved' ? 'idle' : s)), 2500)
    }
    return true
  }

  // Publish = save + go live. Save draft = persist without changing published.
  const onPublish = (data: Data) => persist(data, true)
  const onSaveDraft = (data: Data) => persist(data, false)

  // Preview (TYN-343): "View Page" only ever showed the live published
  // version, with no way to see draft edits in context before hitting
  // Publish. Saves the current canvas as a draft first (so what opens
  // matches exactly what's on screen), then opens /api/builder-preview in a
  // new tab, which turns on Next.js Draft Mode and redirects to wherever
  // this page actually renders.
  const [previewing, setPreviewing] = useState(false)
  const onPreview = async (data: Data) => {
    setPreviewing(true)
    // Opened now, while this is still the click: browsers (Safari always) block a tab that is
    // opened after waiting for the save.
    const tab = window.open('', '_blank')
    if (tab) tab.opener = null
    const url = `/api/builder-preview?slug=${encodeURIComponent(slug)}`
    try {
      // Without a saved draft the preview would show an older one as if it were current.
      if (!(await persist(data, false))) tab?.close()
      else if (tab) tab.location.href = url
      else window.open(url, '_blank', 'noopener,noreferrer')
    } finally {
      setPreviewing(false)
    }
  }

  // Plain-English status shown in the header.
  const pill =
    saveState === 'saving'
      ? { label: 'Saving...', bg: '#3a3320', fg: '#e8c468', bd: '#7a6a2e' }
      : saveState === 'error'
        ? { label: saveProblem, bg: '#3a2020', fg: '#e88', bd: '#7a2e2e' }
        : saveState === 'saved'
          ? { label: 'Draft saved', bg: '#1f3320', fg: '#7fcf86', bd: '#2e5a33' }
          : dirty
            ? { label: 'Unsaved changes', bg: '#3a3320', fg: '#e8c468', bd: '#7a6a2e' }
            : isPublished && hasUnpublished
              ? { label: 'Live - newer draft not published', bg: '#3a3320', fg: '#e8c468', bd: '#7a6a2e' }
              : isPublished
                ? { label: 'Live on site', bg: '#1f3320', fg: '#7fcf86', bd: '#2e5a33' }
                : { label: 'Draft - not live yet', bg: '#262626', fg: '#9b9a9a', bd: '#3a3a3a' }

  const guardLeave = (e: React.MouseEvent) => {
    if (dirty && !window.confirm('You have unsaved changes. Leave without publishing?')) {
      e.preventDefault()
    }
  }

  const headerBtn: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.35rem',
    padding: '0 0.85rem',
    height: '34px',
    borderRadius: '4px',
    border: '1px solid var(--puck-color-grey-09, #d4d4d4)',
    color: 'inherit',
    textDecoration: 'none',
    fontSize: '14px',
    whiteSpace: 'nowrap',
    background: 'transparent',
    cursor: 'pointer',
  }

  return (
    <div className={`puck-dark${previewWidth === 'mobile' ? ' pk-preview-mobile' : ''}`} style={{ height: '100vh' }}>
      {themeCss && <style dangerouslySetInnerHTML={{ __html: themeCss }} />}
      <Puck
        config={config}
        data={initialData}
        onChange={onChange}
        onPublish={onPublish}
        iframe={{ enabled: false }}
        headerTitle={title}
        headerPath={publicPath}
        overrides={{
          // Puck's own default action bar (Duplicate/Delete, top-right) is
          // suppressed entirely - SectionHoverToolbar rebuilds those actions
          // itself as part of one unified toolbar matching Pixieset's actual
          // reference layout, since actionBar's own props don't reliably
          // identify which block they belong to (see SectionHoverToolbar.tsx).
          actionBar: () => <></>,
          componentOverlay: BuilderOverlay,
          drawerItem: DrawerItemClickToAdd,
          // headerActions only injects into Puck's right-side action row - that's
          // why the back button used to land sandwiched between Help and View
          // Page instead of reading as a true "back" control. Puck's own header
          // is a CSS Grid item sized by its own stylesheet; wrapping it in a
          // `header` override to reposition things breaks that sizing (tried and
          // reverted - the header collapsed to a ~225px column). `position: fixed`
          // on just this one button sidesteps Puck's layout entirely and lands it
          // in the true upper-left, just past Puck's own sidebar-toggle icons -
          // BACK_BUTTON_LEFT_OFFSET below was measured against their real
          // rendered position.
          headerActions: ({ children }) => (
            <>
              <Link
                href="/builder"
                onClick={guardLeave}
                aria-label="Back to Pages"
                title="Back to Pages"
                style={{
                  position: 'fixed',
                  top: '19px',
                  left: `${BACK_BUTTON_LEFT_OFFSET}px`,
                  zIndex: 10,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '34px',
                  height: '34px',
                  borderRadius: '4px',
                  border: 'none',
                  background: 'transparent',
                  color: 'inherit',
                  cursor: 'pointer',
                }}
              >
                <BackArrowIcon />
              </Link>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '0 0.7rem',
                  height: '34px',
                  borderRadius: '4px',
                  // A problem is a sentence, so it may take two lines.
                  fontSize: saveState === 'error' ? '12px' : '13px',
                  lineHeight: 1.2,
                  whiteSpace: saveState === 'error' ? 'normal' : 'nowrap',
                  maxWidth: saveState === 'error' ? '320px' : undefined,
                  background: pill.bg,
                  color: pill.fg,
                  border: `1px solid ${pill.bd}`,
                }}
                role={saveState === 'error' ? 'alert' : undefined}
                title={
                  saveState === 'error'
                    ? saveProblem
                    : isPublished
                      ? `This page is live at ${publicPath}`
                      : 'Click Publish to make this page live on your site'
                }
              >
                {pill.label}
              </span>
              <button type="button" style={headerBtn} aria-pressed={showHelp} onClick={() => setShowHelp((v) => !v)} title="How the builder works">
                <span aria-hidden="true">?</span> Help
              </button>
              {isPublished && (
                <Link
                  href={publicPath}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={headerBtn}
                  title={`Open the live page at ${publicPath}`}
                >
                  View Page <span aria-hidden="true">&#8599;</span>
                </Link>
              )}
              <div style={{ display: 'inline-flex', border: '1px solid var(--puck-color-grey-09, #d4d4d4)', borderRadius: '4px', overflow: 'hidden' }}>
                <button
                  type="button"
                  aria-pressed={previewWidth === 'full'}
                  title="Preview at full width"
                  onClick={() => setPreviewWidth('full')}
                  style={{ ...headerBtn, border: 'none', borderRadius: 0, background: previewWidth === 'full' ? 'var(--puck-color-grey-09, #d4d4d4)' : 'transparent' }}
                >
                  <DesktopIcon />
                </button>
                <button
                  type="button"
                  aria-pressed={previewWidth === 'mobile'}
                  title="Preview at mobile width"
                  onClick={() => setPreviewWidth('mobile')}
                  style={{ ...headerBtn, border: 'none', borderRadius: 0, background: previewWidth === 'mobile' ? 'var(--puck-color-grey-09, #d4d4d4)' : 'transparent' }}
                >
                  <MobileIcon />
                </button>
              </div>
              <PreviewButton onPreview={onPreview} style={headerBtn} busy={previewing || saveState === 'saving'} />
              <SaveDraftButton onSave={onSaveDraft} style={headerBtn} saving={saveState === 'saving'} />
              {children}
            </>
          ),
        }}
      />

      {showHelp && <HelpPanel onClose={() => setShowHelp(false)} isPublished={isPublished} />}
    </div>
  )
}

// Preview: saves the current draft, then opens it in a new tab with Draft
// Mode on - shows the actual unpublished edits in context, unlike "View
// Page" which only ever reflects what's currently live (TYN-343). Reads the
// live Puck state via usePuck so it always previews exactly what's on the
// canvas, same as SaveDraftButton below.
function PreviewButton({ onPreview, style, busy }: { onPreview: (data: Data) => void; style: React.CSSProperties; busy: boolean }) {
  // useGetPuck() (a stable getter, not a subscription) instead of usePuck() -
  // this button only needs the current data at click time, not a live prop,
  // so subscribing to the full app state would re-render it on every canvas
  // pointer move for no benefit (see SectionHoverToolbar.tsx for the full
  // writeup of this bug class).
  const getPuck = useGetPuck()
  return (
    <button type="button" style={{ ...style, opacity: busy ? 0.6 : 1, cursor: busy ? 'default' : 'pointer' }} disabled={busy} aria-busy={busy} onClick={() => onPreview(getPuck().appState.data)} title="Preview your unpublished edits in a new tab">
      {busy ? 'Opening preview...' : 'Preview'}
    </button>
  )
}

// Save draft: persists the current document without publishing. Reads the
// live Puck state via useGetPuck so it always saves exactly what is on the
// canvas, without subscribing to every app-state tick (see PreviewButton).
function SaveDraftButton({ onSave, style, saving }: { onSave: (data: Data) => void; style: React.CSSProperties; saving: boolean }) {
  const getPuck = useGetPuck()
  return (
    <button type="button" style={{ ...style, opacity: saving ? 0.6 : 1, cursor: saving ? 'default' : 'pointer' }} disabled={saving} aria-busy={saving} onClick={() => onSave(getPuck().appState.data)} title="Save your work without making it live">
      {saving ? 'Saving...' : 'Save draft'}
    </button>
  )
}

// Short, non-technical guide. Opens from the Help button, closes on overlay
// click or the X. Kept inline so it survives a CSS hiccup like the rest of the
// builder chrome.
function HelpPanel({ onClose, isPublished }: { onClose: () => void; isPublished: boolean }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.55)',
        zIndex: 9999,
        display: 'flex',
        justifyContent: 'flex-end',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-panel-heading"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(380px, 90vw)',
          height: '100%',
          background: '#161616',
          borderLeft: '1px solid rgba(155,154,154,0.2)',
          padding: '1.5rem 1.4rem',
          overflowY: 'auto',
          color: '#e6e1de',
          fontFamily: "var(--font-body, 'Roboto Mono', monospace)",
          fontSize: '0.85rem',
          lineHeight: 1.55,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <strong id="help-panel-heading" style={{ fontFamily: "var(--font-heading, Archivo, sans-serif)", color: '#d6d1ce', fontSize: '1rem' }}>
            How the builder works
          </strong>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help"
            style={{ background: 'transparent', border: 'none', color: '#9b9a9a', fontSize: '1.2rem', cursor: 'pointer', lineHeight: 1 }}
          >
            &times;
          </button>
        </div>

        <Tip n="1" title="Add a section">
          Drag a block from the left panel onto the page, or click it. Blocks stack top to bottom.
        </Tip>
        <Tip n="2" title="Edit a section">
          Click any section on the page. Its settings (text, photos, colors) open in the right panel.
        </Tip>
        <Tip n="3" title="Add your photos">
          In a photo or image block, click Choose Photo to pick from your library, or upload a new one right there.
        </Tip>
        <Tip n="4" title="Reorder or remove">
          Use the arrows on a selected section to move it, or the trash icon to delete it.
        </Tip>
        <Tip n="5" title="Phone vs desktop">
          Sections resize for phones automatically. To hide one on a device, use the section&apos;s <strong>Show on phones</strong> / <strong>Show on desktop</strong> setting.
        </Tip>
        <Tip n="6" title="Save or publish">
          Click <strong>Save draft</strong> to keep your work without going live, or <strong>Publish</strong> to put it on your site. The status pill shows where you stand.
        </Tip>
        <Tip n="7" title="Put it in your menu or make it home">
          Back on the Pages list, use the <strong>In menu</strong> and <strong>Homepage</strong> toggles on each page.
        </Tip>

        <p style={{ color: '#9b9a9a', fontSize: '0.78rem', marginTop: '1.2rem', borderTop: '1px solid rgba(155,154,154,0.15)', paddingTop: '0.9rem' }}>
          {isPublished
            ? 'This page is published. Edits are not live until you click Publish again.'
            : 'This page is still a draft. Visitors cannot see it until you click Publish.'}
        </p>
      </div>
    </div>
  )
}

function BackArrowIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 12H5" />
      <path d="M12 19l-7-7 7-7" />
    </svg>
  )
}

function DesktopIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="4" width="20" height="13" rx="1.5" />
      <path d="M8 21h8M12 17v4" />
    </svg>
  )
}

function MobileIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="7" y="2" width="10" height="20" rx="2" />
      <path d="M11 18h2" />
    </svg>
  )
}

function Tip({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: '0.7rem', marginBottom: '0.95rem' }}>
      <span
        style={{
          flex: '0 0 auto',
          width: 22,
          height: 22,
          borderRadius: '50%',
          background: '#d6d1ce',
          color: '#0c0c0c',
          fontSize: '0.72rem',
          fontWeight: 700,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {n}
      </span>
      <span>
        <strong style={{ color: '#d6d1ce' }}>{title}.</strong>{' '}
        <span style={{ color: '#c8c3c0' }}>{children}</span>
      </span>
    </div>
  )
}
