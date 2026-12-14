'use client'

import { useCallback, useEffect, useRef } from 'react'
import { previewVarMap, type SiteTheme } from '@/app/lib/siteTheme'
import { ApplyPhotoTreatment } from './ApplyPhotoTreatment'

// Shared pieces between the standalone /design editor (DesignClient.tsx) and
// the embedded Design tab inside the /builder Website hub (SiteEditorClient.tsx),
// so both present the exact same controls instead of two diverging copies.

export const FONT_OPTIONS: { label: string; value: SiteTheme['headingFont'] }[] = [
  { label: 'Poppins', value: 'poppins' },
  { label: 'Tangerine', value: 'tangerine' },
  { label: 'Abril Fatface', value: 'abril' },
  { label: 'Cormorant Garamond', value: 'cormorant' },
  { label: 'Barlow', value: 'barlow' },
  { label: 'Jost', value: 'jost' },
]

// The script role is intentionally a short list: it is meant for single-word
// moments (the Inquire CTA), not body copy, so offering every face invites
// misuse.
export const SCRIPT_FONT_OPTIONS: { label: string; value: SiteTheme['scriptFont'] }[] = [
  { label: 'Parisienne', value: 'parisienne' },
  { label: 'Birthstone', value: 'birthstone' },
  { label: 'Tangerine', value: 'tangerine' },
]
export const SPACING_OPTIONS: { label: string; value: SiteTheme['spacingScale'] }[] = [
  { label: 'Compact', value: 'compact' },
  { label: 'Normal', value: 'normal' },
  { label: 'Spacious', value: 'spacious' },
]
export const BUTTON_OPTIONS: { label: string; value: SiteTheme['buttonStyle'] }[] = [
  { label: 'Sharp', value: 'sharp' },
  { label: 'Rounded', value: 'rounded' },
  { label: 'Pill', value: 'pill' },
  { label: 'Rounded, one square corner', value: 'leaf' },
]
export const GRAIN_OPTIONS: { label: string; value: SiteTheme['paperGrain'] }[] = [
  { label: 'None', value: 'none' },
  { label: 'Subtle', value: 'subtle' },
  { label: 'Medium', value: 'medium' },
  { label: 'Strong', value: 'strong' },
]
export const PHOTO_TREATMENT_OPTIONS: { label: string; value: SiteTheme['photoTreatment'] }[] = [
  { label: 'Full color', value: 'color' },
  { label: 'Muted', value: 'muted' },
  { label: 'Nearly black & white', value: 'faded' },
  { label: 'Black & white', value: 'bw' },
]
export const SHARPENING_OPTIONS: { label: string; value: SiteTheme['sharpeningLevel'] }[] = [
  { label: 'None', value: 'none' },
  { label: 'Subtle', value: 'subtle' },
  { label: 'Moderate', value: 'moderate' },
  { label: 'Strong', value: 'strong' },
]

export const COLOR_FIELDS: {
  key: keyof Pick<
    SiteTheme,
    | 'colorBg'
    | 'colorBgAccent'
    | 'colorHeading'
    | 'colorBody'
    | 'colorDetail'
    | 'colorBtnBg'
    | 'colorBgCard'
    | 'colorBgHover'
    | 'colorBgOverlay'
    | 'colorBtnText'
    | 'colorBtnHover'
    | 'colorBorder'
    | 'colorBorderSubtle'
    | 'colorBorderSolid'
  >
  label: string
}[] = [
  { key: 'colorBg', label: 'Background color' },
  { key: 'colorBgAccent', label: 'Accent background color' },
  { key: 'colorHeading', label: 'Heading text color' },
  { key: 'colorBody', label: 'Body text color' },
  { key: 'colorDetail', label: 'Detail / muted text color' },
  { key: 'colorBtnBg', label: 'Button color' },
  // Added so a light/dark inversion is achievable entirely from /design.
  // These were hardcoded dark in tokens.css, which meant switching to a light
  // ground left dark cards and near-invisible borders behind.
  { key: 'colorBtnText', label: 'Button text color' },
  { key: 'colorBtnHover', label: 'Button hover color' },
  { key: 'colorBgCard', label: 'Card background color' },
  { key: 'colorBgHover', label: 'Hover background color' },
  { key: 'colorBgOverlay', label: 'Overlay color (boxes on photos, and the wash behind hero text)' },
  { key: 'colorBorder', label: 'Border color' },
  { key: 'colorBorderSubtle', label: 'Subtle border color' },
  { key: 'colorBorderSolid', label: 'Solid border color' },
]

// TYN-338: the taped/polaroid photo-frame treatment (gallery album, portfolio
// teaser, about headshot, blog cards, builder PhotoGallery block) used to be a
// hardcoded sitewide constant. tapeColor is usually an rgba() value, not a
// hex, so its swatch preview in ColorInput won't parse - the text field still
// accepts and applies any valid CSS color.
export const TAPE_FIELDS: { key: keyof Pick<SiteTheme, 'tapeMatColor' | 'tapeColor'>; label: string }[] = [
  { key: 'tapeMatColor', label: 'Photo mat color' },
  { key: 'tapeColor', label: 'Tape strip color' },
]
export const TAPE_SHADOW_OPTIONS: { label: string; value: SiteTheme['tapeShadow'] }[] = [
  { label: 'None', value: 'none' },
  { label: 'Soft', value: 'soft' },
  { label: 'Medium', value: 'medium' },
  { label: 'Strong', value: 'strong' },
]

// TYN-352: the navbar's solid colors (after the page is scrolled). Unlike the
// palette above these start empty and mean "follow the button colors", so each
// has a reset back to that.
export const NAV_FIELDS: {
  key: keyof Pick<SiteTheme, 'colorNavBg' | 'colorNavText'>
  label: string
  resetLabel: string
}[] = [
  { key: 'colorNavBg', label: 'Navbar color', resetLabel: 'Use button color' },
  { key: 'colorNavText', label: 'Navbar text color', resetLabel: 'Use button text color' },
]

// `keepMounted` holds a section's work (a running Apply to all photos) while it is shut.
export function AccordionRow({ label, isOpen, onToggle, children, keepMounted }: { label: string; isOpen: boolean; onToggle: () => void; children: React.ReactNode; keepMounted?: boolean }) {
  return (
    <div style={{ borderBottom: '1px solid #1a1a1a' }}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 4px', background: 'none', border: 'none', color: '#e6e1de', fontSize: 13.5, fontWeight: 500, cursor: 'pointer', textAlign: 'left' }}
      >
        {label}
        <span style={{ color: '#6b6a6a', transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}>&#9660;</span>
      </button>
      {(isOpen || keepMounted) && <div hidden={!isOpen} style={{ padding: '2px 4px 16px' }}>{children}</div>}
    </div>
  )
}

export function FieldLabel({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <label style={{ display: 'block', color: '#9b9a9a', fontSize: 11.5, marginBottom: 6, ...style }}>{children}</label>
}

export function Select<T extends string>({
  value,
  onChange,
  options,
  disabled,
  ariaLabel,
}: {
  value: T
  onChange: (v: string) => void
  options: { label: string; value: T }[]
  disabled?: boolean
  ariaLabel?: string
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      aria-label={ariaLabel}
      style={{
        width: '100%',
        background: '#1a1a1a',
        color: '#e6e1de',
        border: '1px solid #2a2a2a',
        borderRadius: 5,
        padding: '8px 10px',
        fontSize: 13,
        opacity: disabled ? 0.5 : 1,
        cursor: disabled ? 'not-allowed' : undefined,
      }}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  )
}

export function ColorInput({
  value, onChange, ariaLabel, placeholder,
}: { value: string; onChange: (v: string) => void; ariaLabel?: string; placeholder?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <input
        type="color"
        value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#000000'}
        aria-label={ariaLabel ? `${ariaLabel} picker` : undefined}
        onChange={(e) => onChange(e.target.value)}
        // An empty value shows the picker's black, which was never chosen, so
        // dim it. Only for fields that can be empty (those that pass a
        // placeholder): every other color always has a value.
        style={{ width: 36, height: 32, padding: 0, border: '1px solid #2a2a2a', borderRadius: 4, background: 'none', cursor: 'pointer', ...(placeholder && !value ? { opacity: 0.35 } : {}) }}
      />
      <input
        type="text"
        value={value}
        aria-label={ariaLabel}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        style={{ flex: 1, background: '#1a1a1a', color: '#e6e1de', border: '1px solid #2a2a2a', borderRadius: 5, padding: '7px 10px', fontSize: 13, fontFamily: 'monospace' }}
      />
    </div>
  )
}

// Renders the full set of accordion sections (Logo & Branding, Fonts, Colors,
// Animations, Spacing, Buttons) for a given theme + setter, so both consumers
// share one implementation of "what the controls look like."
export function DesignSections({
  theme, set, open, setOpen, ImagePickerField, unsavedChanges = false,
}: {
  unsavedChanges?: boolean
  theme: SiteTheme
  set: <K extends keyof SiteTheme>(key: K, value: SiteTheme[K]) => void
  open: string | null
  setOpen: (s: string | null) => void
  ImagePickerField: React.ComponentType<{ value?: string; onChange: (v: string) => void; keepOriginal?: boolean }>
}) {
  return (
    <>
      <AccordionRow label="Logo & Branding" isOpen={open === 'logo'} onToggle={() => setOpen(open === 'logo' ? null : 'logo')}>
        <FieldLabel>Logo image</FieldLabel>
        <ImagePickerField keepOriginal value={theme.logoUrl} onChange={(v) => set('logoUrl', v)} />
        <p style={{ color: '#6b6a6a', fontSize: 11, marginTop: 8 }}>Leave empty to show the text wordmark instead of an image.</p>
        <FieldLabel style={{ marginTop: 16 }}>Favicon</FieldLabel>
        <ImagePickerField keepOriginal value={theme.faviconUrl} onChange={(v) => set('faviconUrl', v)} />
        <p style={{ color: '#6b6a6a', fontSize: 11, marginTop: 8 }}>Shown in the browser tab. Leave empty to use the site&apos;s default favicon.</p>
      </AccordionRow>

      <AccordionRow label="Watermark" isOpen={open === 'watermark'} onToggle={() => setOpen(open === 'watermark' ? null : 'watermark')}>
        <FieldLabel>Watermark image</FieldLabel>
        <ImagePickerField keepOriginal value={theme.watermarkUrl} onChange={(v) => set('watermarkUrl', v)} />
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#e6e1de', fontSize: 13, cursor: 'pointer', marginTop: 12 }}>
          <input type="checkbox" checked={theme.watermarkEnabled} onChange={(e) => set('watermarkEnabled', e.target.checked)} />
          Apply watermark to gallery previews
        </label>
        <p style={{ color: '#6b6a6a', fontSize: 11, marginTop: 8 }}>
          Added to the gallery and portfolio preview images of new uploads, and of existing photos when you press Apply to
          all photos (under Texture). Photos a client downloads through &quot;Allow Photo Downloads&quot; are never watermarked.
        </p>
      </AccordionRow>

      <AccordionRow label="Fonts" isOpen={open === 'fonts'} onToggle={() => setOpen(open === 'fonts' ? null : 'fonts')}>
        <FieldLabel>Heading font</FieldLabel>
        <Select ariaLabel="Heading font" value={theme.headingFont} onChange={(v) => set('headingFont', v as SiteTheme['headingFont'])} options={FONT_OPTIONS} />
        <FieldLabel style={{ marginTop: 12 }}>Body font</FieldLabel>
        <Select ariaLabel="Body font" value={theme.bodyFont} onChange={(v) => set('bodyFont', v as SiteTheme['bodyFont'])} options={FONT_OPTIONS} />
        <FieldLabel style={{ marginTop: 12 }}>Accent font (italic serif)</FieldLabel>
        <Select ariaLabel="Accent font" value={theme.accentFont} onChange={(v) => set('accentFont', v as SiteTheme['accentFont'])} options={FONT_OPTIONS} />
        <FieldLabel style={{ marginTop: 12 }}>Script font</FieldLabel>
        <Select ariaLabel="Script font" value={theme.scriptFont} onChange={(v) => set('scriptFont', v as SiteTheme['scriptFont'])} options={SCRIPT_FONT_OPTIONS} />
      </AccordionRow>

      <AccordionRow label="Colors" isOpen={open === 'colors'} onToggle={() => setOpen(open === 'colors' ? null : 'colors')}>
        {COLOR_FIELDS.map((f, i) => (
          <div key={f.key} style={{ marginTop: i === 0 ? 0 : 12 }}>
            <FieldLabel>{f.label}</FieldLabel>
            <ColorInput ariaLabel={f.label} value={theme[f.key]} onChange={(v) => set(f.key, v)} />
          </div>
        ))}
      </AccordionRow>

      <AccordionRow label="Navbar" isOpen={open === 'navbar'} onToggle={() => setOpen(open === 'navbar' ? null : 'navbar')}>
        {NAV_FIELDS.map((f, i) => (
          <div key={f.key} style={{ marginTop: i === 0 ? 0 : 12 }}>
            <FieldLabel>{f.label}</FieldLabel>
            <ColorInput
              value={theme[f.key]}
              onChange={(v) => set(f.key, v)}
              ariaLabel={f.label}
              placeholder="Same as button"
            />
            {theme[f.key] && (
              <button
                type="button"
                onClick={() => set(f.key, '')}
                style={{ marginTop: 6, background: 'none', border: 'none', padding: 0, color: '#9b9a9a', fontSize: 11.5, textDecoration: 'underline', cursor: 'pointer' }}
              >
                {f.resetLabel}
              </button>
            )}
          </div>
        ))}
        <p style={{ color: '#6b6a6a', fontSize: 11, marginTop: 8 }}>
          The menu bar is see-through over the top of a page and turns solid once visitors scroll. These set its colors
          from then on. Left empty, it follows your button colors.
        </p>
        <p style={{ color: '#6b6a6a', fontSize: 11, marginTop: 8 }}>
          If you change the bar color, check that the text color still reads on it.
        </p>
      </AccordionRow>

      <AccordionRow label="Photo Frame" isOpen={open === 'photoFrame'} onToggle={() => setOpen(open === 'photoFrame' ? null : 'photoFrame')}>
        {TAPE_FIELDS.map((f, i) => (
          <div key={f.key} style={{ marginTop: i === 0 ? 0 : 12 }}>
            <FieldLabel>{f.label}</FieldLabel>
            <ColorInput ariaLabel={f.label} value={theme[f.key]} onChange={(v) => set(f.key, v)} />
          </div>
        ))}
        <FieldLabel style={{ marginTop: 12 }}>Photo frame shadow</FieldLabel>
        <Select ariaLabel="Photo frame shadow" value={theme.tapeShadow} onChange={(v) => set('tapeShadow', v as SiteTheme['tapeShadow'])} options={TAPE_SHADOW_OPTIONS} />
        <p style={{ color: '#6b6a6a', fontSize: 11, marginTop: 8 }}>
          The taped photo frame is opt-in wherever it appears: per gallery in the gallery settings, and per block in the page
          builder. Nothing uses it unless you turn it on there.
        </p>
        <p style={{ color: '#6b6a6a', fontSize: 11, marginTop: 8 }}>Used by the Taped and Polaroid photo styles across the portfolio, galleries, and builder.</p>
      </AccordionRow>

      <AccordionRow label="Animations" isOpen={open === 'animations'} onToggle={() => setOpen(open === 'animations' ? null : 'animations')}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#e6e1de', fontSize: 13, cursor: 'pointer' }}>
          <input type="checkbox" checked={theme.animationsEnabled} onChange={(e) => set('animationsEnabled', e.target.checked)} />
          Enable animations
        </label>
        <p style={{ color: '#6b6a6a', fontSize: 11, marginTop: 8 }}>Turns off decorative transitions/animations sitewide when unchecked.</p>
      </AccordionRow>

      <AccordionRow label="Performance" isOpen={open === 'performance'} onToggle={() => setOpen(open === 'performance' ? null : 'performance')}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#e6e1de', fontSize: 13, cursor: 'pointer' }}>
          <input type="checkbox" checked={theme.performanceMode} onChange={(e) => set('performanceMode', e.target.checked)} />
          Performance mode
        </label>
        <p style={{ color: '#6b6a6a', fontSize: 11, marginTop: 8 }}>
          Turns off the paper grain texture, the one effect drawn over the whole page on every frame, so scrolling stays
          smooth on slower computers and phones. Your Paper grain choice is kept and comes back when you turn this off.
          Photo color is not affected: it is applied to each photo when it is processed. Leave unchecked for the full look.
        </p>
      </AccordionRow>

      <AccordionRow label="Spacing" isOpen={open === 'spacing'} onToggle={() => setOpen(open === 'spacing' ? null : 'spacing')}>
        <FieldLabel>Overall spacing</FieldLabel>
        <Select ariaLabel="Overall spacing" value={theme.spacingScale} onChange={(v) => set('spacingScale', v as SiteTheme['spacingScale'])} options={SPACING_OPTIONS} />
      </AccordionRow>

      <AccordionRow label="Buttons" isOpen={open === 'buttons'} onToggle={() => setOpen(open === 'buttons' ? null : 'buttons')}>
        <FieldLabel>Button shape</FieldLabel>
        <Select ariaLabel="Button shape" value={theme.buttonStyle} onChange={(v) => set('buttonStyle', v as SiteTheme['buttonStyle'])} options={BUTTON_OPTIONS} />
      </AccordionRow>

      <AccordionRow label="Texture" keepMounted isOpen={open === 'texture'} onToggle={() => setOpen(open === 'texture' ? null : 'texture')}>
        <FieldLabel>Paper grain</FieldLabel>
        {theme.performanceMode && (
          <p style={{ color: '#c9a45c', fontSize: 11, marginBottom: 8 }}>
            Off while Performance mode is on. Your grain choice is kept and applies again when you turn it off.
          </p>
        )}
        <Select value={theme.paperGrain} onChange={(v) => set('paperGrain', v as SiteTheme['paperGrain'])} options={GRAIN_OPTIONS} disabled={theme.performanceMode} ariaLabel="Paper grain" />
        <p style={{ color: '#6b6a6a', fontSize: 11, marginTop: 8 }}>
          A fine paper texture over the whole site. Keep it low: past &quot;Medium&quot; it starts competing with your photos
          instead of sitting under them.
        </p>
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#e6e1de', fontSize: 13, cursor: 'pointer', marginTop: 12 }}>
          <input type="checkbox" checked={theme.softBandEdges} onChange={(e) => set('softBandEdges', e.target.checked)} />
          Soft section edges
        </label>
        <p style={{ color: '#6b6a6a', fontSize: 11, marginTop: 8 }}>
          Where an olive or deep-olive band meets the section above or below it, it fades into that color over a short
          stretch instead of ending in a hard line. Uncheck for the hard edge.
        </p>
        <FieldLabel style={{ marginTop: 12 }}>Photo color treatment</FieldLabel>
        <Select value={theme.photoTreatment} onChange={(v) => set('photoTreatment', v as SiteTheme['photoTreatment'])} options={PHOTO_TREATMENT_OPTIONS} ariaLabel="Photo color treatment" />
        <p style={{ color: '#6b6a6a', fontSize: 11, marginTop: 8 }}>
          Applied to each photo&apos;s web sizes when it is uploaded or reprocessed, so it costs nothing while visitors
          scroll. Photos you have already uploaded keep their current look until you press Apply to all photos. Your
          uploaded files are never altered, and a client&apos;s download is always the untouched original.
        </p>
        <ApplyPhotoTreatment blocked={unsavedChanges} />
      </AccordionRow>

      <AccordionRow label="Photo Sharpening" isOpen={open === 'sharpening'} onToggle={() => setOpen(open === 'sharpening' ? null : 'sharpening')}>
        <FieldLabel>Sharpening level</FieldLabel>
        <Select ariaLabel="Sharpening level" value={theme.sharpeningLevel} onChange={(v) => set('sharpeningLevel', v as SiteTheme['sharpeningLevel'])} options={SHARPENING_OPTIONS} />
        <p style={{ color: '#6b6a6a', fontSize: 11, marginTop: 8 }}>
          Applied to the web-display copies of new uploads, and of existing photos when you press Apply to all photos
          (under Texture). The full-resolution original a client downloads is never altered.
        </p>
      </AccordionRow>
    </>
  )
}

// Real-time live-preview sync: posts the current theme to a preview target
// (an iframe's contentWindow, and/or a popped-out tab) on every change, and
// answers the DesignPreviewBridge's ready handshake so a (re)mounted preview
// gets the current draft immediately, not just on the next edit.
export function useDesignPreviewSync(theme: SiteTheme, active: boolean) {
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const previewWinRef = useRef<Window | null>(null)
  const themeRef = useRef(theme)
  themeRef.current = theme

  const postToTarget = useCallback((win: Window | null | undefined) => {
    if (!win) return
    win.postMessage(
      { type: 'THP_DESIGN_PREVIEW', vars: previewVarMap(themeRef.current), animationsEnabled: themeRef.current.animationsEnabled },
      window.location.origin,
    )
  }, [])

  useEffect(() => {
    if (!active) return
    postToTarget(iframeRef.current?.contentWindow)
    if (previewWinRef.current && !previewWinRef.current.closed) postToTarget(previewWinRef.current)
  }, [theme, active, postToTarget])

  useEffect(() => {
    if (!active) return
    function handleReady(event: MessageEvent) {
      if (event.origin !== window.location.origin) return
      if ((event.data as { type?: string } | undefined)?.type !== 'THP_DESIGN_PREVIEW_READY') return
      postToTarget(event.source as Window)
    }
    window.addEventListener('message', handleReady)
    return () => window.removeEventListener('message', handleReady)
  }, [active, postToTarget])

  const openPreviewTab = useCallback((href: string) => {
    const sep = href.includes('?') ? '&' : '?'
    const win = window.open(`${href}${sep}__designPreview=1`, '_blank')
    previewWinRef.current = win
  }, [])

  return { iframeRef, openPreviewTab }
}
