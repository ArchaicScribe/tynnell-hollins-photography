// Client-safe theme utilities (TYN-314): the SiteTheme shape, its defaults,
// and pure CSS-var mapping. Deliberately has NO imports from 'payload' or
// '@payload-config' - those pull in server-only code (next/cache's
// revalidatePath, used by several collection hooks) transitively through
// payload.config.ts, which breaks the client bundle for /design's
// 'use client' editor if it's imported from the same module as
// getSiteDesign() (see app/lib/siteDesign.ts, the server-only counterpart).
// Rising Roots adds a display serif, a body sans, a letterspaced label sans and
// a script to the original Poppins/Tangerine/Abril set. NyghtSerif and Nostalgia
// (what the reference template actually uses) are commercially licensed and are
// deliberately not embedded - Cormorant Garamond and Parisienne stand in.
import { isWholeCssValue } from './themeValue'

export type FontChoice = 'poppins' | 'tangerine' | 'abril' | 'cormorant' | 'barlow' | 'jost'
export type ScriptChoice = 'parisienne' | 'tangerine' | 'birthstone'

// Shell-level finishes: applied by the shell over whatever photos exist,
// rather than baked into the files themselves.
export type PaperGrain = 'none' | 'subtle' | 'medium' | 'strong'
export type PhotoTreatment = 'color' | 'muted' | 'faded' | 'bw'
export type TapeShadow = 'none' | 'soft' | 'medium' | 'strong'

export interface SiteTheme {
  logoUrl: string
  faviconUrl: string
  watermarkEnabled: boolean
  watermarkUrl: string
  headingFont: FontChoice
  bodyFont: FontChoice
  accentFont: FontChoice
  scriptFont: ScriptChoice
  colorBg: string
  colorBgAccent: string
  colorHeading: string
  colorBody: string
  colorDetail: string
  colorBtnBg: string
  colorBgCard: string
  colorBgHover: string
  colorBgOverlay: string
  colorBtnText: string
  colorBtnHover: string
  // Navbar colours once the bar turns solid (TYN-352). Empty means "follow the
  // button colours", which is what the navbar did before it had its own.
  colorNavBg: string
  colorNavText: string
  colorBorder: string
  colorBorderSubtle: string
  colorBorderSolid: string
  tapeMatColor: string
  tapeColor: string
  tapeShadow: TapeShadow
  paperGrain: PaperGrain
  photoTreatment: PhotoTreatment
  spacingScale: 'compact' | 'normal' | 'spacious'
  buttonStyle: 'sharp' | 'rounded' | 'pill' | 'leaf'
  animationsEnabled: boolean
  performanceMode: boolean
  // Band sections (olive, deep olive) fade into their neighbours at the top and bottom
  // instead of meeting them in a hard line.
  softBandEdges: boolean
  sharpeningLevel: 'none' | 'subtle' | 'moderate' | 'strong'
}

export const DEFAULT_THEME: SiteTheme = {
  logoUrl: '',
  faviconUrl: '',
  watermarkEnabled: false,
  watermarkUrl: '',
  headingFont: 'poppins',
  bodyFont: 'poppins',
  accentFont: 'cormorant',
  scriptFont: 'parisienne',
  colorBg: '#0C0C0C',
  colorBgAccent: '#131313',
  colorHeading: '#D6D1CE',
  colorBody: '#E6E1DE',
  colorDetail: '#9B9A9A',
  colorBtnBg: '#9B9A9A',
  colorBgCard: '#1a1a1a',
  colorBgHover: '#222222',
  colorBgOverlay: 'rgba(12, 12, 12, 0.76)',
  colorBtnText: '#E6E1DE',
  colorBtnHover: '#807F7F',
  colorNavBg: '',
  colorNavText: '',
  colorBorder: 'rgba(214, 209, 206, 0.08)',
  colorBorderSubtle: 'rgba(214, 209, 206, 0.06)',
  colorBorderSolid: '#1e1e1e',
  tapeMatColor: '#f4efe8',
  tapeColor: 'rgba(214, 209, 206, 0.42)',
  tapeShadow: 'soft',
  paperGrain: 'none',
  photoTreatment: 'color',
  spacingScale: 'normal',
  buttonStyle: 'sharp',
  animationsEnabled: true,
  performanceMode: false,
  softBandEdges: true,
  sharpeningLevel: 'none',
}

// Every face except poppins maps to its own next/font variable. poppins is the
// historic default for heading/body, so those two roles skip the override
// entirely and fall through to tokens.css rather than emitting a redundant var.
const FONT_ROLE_VAR: Record<Exclude<FontChoice, 'poppins'> | 'parisienne' | 'birthstone', string> = {
  tangerine: 'var(--font-display)',
  abril: 'var(--font-display-bold)',
  cormorant: 'var(--font-serif)',
  barlow: 'var(--font-sans)',
  jost: 'var(--font-label)',
  parisienne: 'var(--font-script)',
  birthstone: 'var(--font-script-birthstone)',
}

const POPPINS_VAR = "'Poppins', sans-serif"

// Unlike heading/body, the accent and script roles have no historic default to
// fall through to, so they always emit a concrete value.
function fontVar(choice: FontChoice | ScriptChoice): string {
  return choice === 'poppins' ? POPPINS_VAR : FONT_ROLE_VAR[choice]
}

const SPACE_SCALE: Record<SiteTheme['spacingScale'], number> = {
  compact: 0.75,
  normal: 1,
  spacious: 1.35,
}

// Grain opacity is kept low on purpose. Above ~0.09 the texture starts
// competing with the photography instead of sitting under it.
const GRAIN_OPACITY: Record<PaperGrain, string> = {
  none: '0',
  subtle: '0.035',
  medium: '0.06',
  strong: '0.09',
}

// saturate() rather than grayscale() so "muted" and "faded" are real points on
// the same axis; bw is the 0 end of it.
const PHOTO_SATURATION: Record<PhotoTreatment, string> = {
  color: '1',
  muted: '0.65',
  faded: '0.3',
  bw: '0',
}

// The saturation a treatment bakes into photos (1 = natural, nothing to do).
export function photoSaturation(treatment: PhotoTreatment): number {
  return Number(PHOTO_SATURATION[treatment])
}

// Warm, low-alpha shadows rather than near-black. On a bone ground a
// rgba(0,0,0,0.45) drop reads as grime under the print; these are tinted
// toward the olive so the frame sits on the paper instead of hovering over it.
const TAPE_SHADOW: Record<TapeShadow, string> = {
  none: 'none',
  soft: '0 4px 14px rgba(60, 55, 40, 0.10)',
  medium: '0 8px 22px rgba(60, 55, 40, 0.16)',
  strong: '0 14px 32px rgba(60, 55, 40, 0.24)',
}

const BTN_RADIUS: Record<SiteTheme['buttonStyle'], string> = {
  sharp: '2px',
  rounded: '8px',
  pill: '999px',
  // Rising Roots: rounded on three corners, the bottom-left one square.
  leaf: '23px 23px 23px 0',
}

// Variables themeToCssVarMap only writes while they have a value. The live
// preview has to remove these when they disappear from a draft, because it
// otherwise only ever sets what it receives.
export const OPTIONAL_THEME_VARS = ['--color-nav-bg', '--color-nav-text'] as const

// Maps theme values to concrete CSS custom-property values. Shared by the
// server-rendered <style> override (themeToCssVars) and the client-side live
// preview bridge (DesignClient/DesignPreviewBridge), so both stay in sync.
export function themeToCssVarMap(theme: SiteTheme): Record<string, string> {
  const map: Record<string, string> = {
    '--color-bg': theme.colorBg,
    '--color-bg-accent': theme.colorBgAccent,
    '--color-heading': theme.colorHeading,
    '--color-body': theme.colorBody,
    '--color-detail': theme.colorDetail,
    '--color-btn-bg': theme.colorBtnBg,
    '--color-bg-card': theme.colorBgCard,
    '--color-bg-hover': theme.colorBgHover,
    '--color-bg-overlay': theme.colorBgOverlay,
    '--color-btn-text': theme.colorBtnText,
    '--color-btn-hover': theme.colorBtnHover,
    '--color-border': theme.colorBorder,
    '--color-border-subtle': theme.colorBorderSubtle,
    '--color-border-solid': theme.colorBorderSolid,
    '--tape-mat': theme.tapeMatColor,
    '--tape-color': theme.tapeColor,
    '--tape-shadow': TAPE_SHADOW[theme.tapeShadow],
    // Performance mode turns the grain off: the one effect still drawn over the
    // whole page on every frame.
    '--paper-grain-opacity': theme.performanceMode ? '0' : GRAIN_OPACITY[theme.paperGrain],
    // The grain is a full-viewport fixed layer: at opacity 0 the browser skips
    // painting it but can still keep the layer, so it is removed outright when
    // it would be invisible (no grain chosen, or Performance mode).
    '--paper-grain-display': theme.performanceMode || theme.paperGrain === 'none' ? 'none' : 'block',
    '--photo-saturation': PHOTO_SATURATION[theme.photoTreatment],
    // The live filter, for any photo that is not a pre-muted rendition (a full-size
    // original, a legacy file, a static image): the thumbnail, card and hero sizes
    // have the treatment baked in (app/lib/photoFinish.ts) and are skipped in
    // globals.css. Written only when it does something: at natural colour it is
    // `none`, because saturate(1) is invisible but still makes the browser filter.
    '--photo-filter':
      PHOTO_SATURATION[theme.photoTreatment] === '1' ? 'none' : `saturate(${PHOTO_SATURATION[theme.photoTreatment]})`,
    '--space-scale': String(SPACE_SCALE[theme.spacingScale]),
    '--btn-radius': BTN_RADIUS[theme.buttonStyle],
    // The length of the fade at a band section's top and bottom edge (globals.css). Zero
    // when off, which collapses the fade layers to nothing.
    '--band-edge-size': theme.softBandEdges ? 'clamp(2.5rem, 6vw, 4.5rem)' : '0px',
  }
  // Only written once chosen: a default colour here would replace the button
  // colour the navbar follows today. Navbar.module.css falls back to it.
  // Trimmed: a stray space would define the variable as blank, and a defined
  // variable never takes the var() fallback.
  const navBg = theme.colorNavBg?.trim()
  const navText = theme.colorNavText?.trim()
  if (navBg) map['--color-nav-bg'] = navBg
  if (navText) map['--color-nav-text'] = navText
  if (theme.headingFont !== 'poppins') map['--font-heading'] = FONT_ROLE_VAR[theme.headingFont]
  if (theme.bodyFont !== 'poppins') map['--font-body'] = FONT_ROLE_VAR[theme.bodyFont]
  map['--font-accent'] = fontVar(theme.accentFont)
  map['--font-script-role'] = fontVar(theme.scriptFont)
  return map
}

// What the live preview is sent. It only sets what it receives, so the heading and body fonts
// are included even for Poppins, which the stylesheet otherwise supplies.
export function previewVarMap(theme: SiteTheme): Record<string, string> {
  return {
    '--font-heading': fontVar(theme.headingFont),
    '--font-body': fontVar(theme.bodyFont),
    ...themeToCssVarMap(theme),
  }
}

// Builds the `:root{...}` declaration body (no selector wrapper) for the
// server-rendered <style> tag in the (site) root layout.
export function themeToCssVars(theme: SiteTheme): string {
  return Object.entries(themeToCssVarMap(theme))
    // Written into the page as it is, so a value that could end the declaration, the rule or
    // the style tag, or that leaves a bracket or quote open, is left out. The stylesheet's own
    // value then applies. A semicolon typed on the end is harmless and is taken off first.
    .map(([k, v]) => [k, String(v).replace(/[\s;]+$/, '')] as const)
    .filter(([, v]) => !/[<>{};]|\/\*/.test(v) && isWholeCssValue(v))
    .map(([k, v]) => `${k}: ${v};`)
    .join('\n  ')
}
