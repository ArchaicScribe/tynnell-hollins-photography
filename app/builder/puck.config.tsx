/* eslint-disable @typescript-eslint/no-explicit-any */
// On-brand section-block library for the visual builder (TYN-217 + TYN-220 image
// picker + TYN-221 style controls).
//
// Pictures use PageImage (a plain img, not next/image) so the same config renders identically
// in the client editor and on the server (/[slug]). Layout is responsive via
// flexbox wrap + grid auto-fit (no media queries needed in inline styles).
//
// Render props are typed `any`: Puck's generic Config doesn't carry per-block
// prop types, and each block's shape is pinned by its fields/defaultProps.
//
// Brand tokens: bg #0C0C0C, accent #131313, heading #D6D1CE, body #E6E1DE,
// detail #9B9A9A. Fonts come from the site layout CSS vars (with fallbacks).
import type { ReactNode } from 'react'
import type { Config } from '@measured/puck'
import { ImagePickerField } from './ImagePickerField'
import { FreeformPhotoCanvasField } from './FreeformPhotoCanvasField'
import { ScrollFadeImage } from './ScrollFadeImage'
import { ParallaxLayer } from './ParallaxLayer'
import { FadeUp } from './FadeUp'
import { STAGGER_CSS, staggerItem } from './stagger'
import type { PhotoMovement } from '@/app/hooks/parallax'
import { SpecialtiesRevealBlock } from './SpecialtiesRevealBlock'
import { PhotoCarouselBlock } from './PhotoCarouselBlock'
import { ImageSlideshowBlock } from './ImageSlideshowBlock'
import { PinOffset } from './PinOffset'
import CategoryPhotoGrid from '@/app/(site)/portfolio/_components/CategoryPhotoGrid'
import AlbumGridComponent from '@/app/(site)/portfolio/_components/AlbumGrid'
import ServicesGridComponent from '@/app/(site)/services/_components/ServicesGrid'
import TestimonialsListComponent from '@/app/(site)/testimonials/_components/TestimonialsList'
import StickyPanelsComponent from '@/app/components/StickyPanels/StickyPanels'
import PaneWindow from '@/app/components/StickyPanels/PaneWindow'
import EmailSignupFormComponent from '@/app/components/EmailSignup/EmailSignupForm'
import BlogClientComponent from '@/app/(site)/blog/BlogClient'
import { AccordionBlock } from './AccordionBlock'
import { QuizBlock } from './QuizBlock'
import { canvasIsEdgeToEdge } from '@/app/lib/navHero'
import { TypewriterText } from './TypewriterText'
import ContactForm from '@/app/(site)/contact/ContactForm'
import InquiryFormComponent from '@/app/(site)/contact/InquiryForm'
import PageImage from './PageImage'
import { PhotoDescriptions } from './PhotoDescriptions'
import { LayoutVariantField, type LayoutOption } from './LayoutVariantField'
import { GateEmpty, hideUntilFilledField } from './hideUntilFilled'
import { BUSINESS_NAME } from '@/app/lib/constants'
import { cssUrl } from '@/app/lib/cssUrl'
import { blendBackground } from './blendSpacer'
import { statementIsEmpty, pathChoiceIsEmpty, statsIsEmpty, splitIsEmpty, ctaIsEmpty, albumsIsEmpty, testimonialsIsEmpty, signupIsEmpty, packagesIsEmpty, stepsIsEmpty, columnsIsEmpty, faqIsEmpty, linesOf } from './emptyRules'

// CSS-var-backed (TYN-314) so page-builder content follows the site-wide
// Design editor theme, not a fixed palette - fallbacks match tokens.css's
// defaults for when the var isn't set (e.g. isolated tooling/tests).
const C = {
  bg: 'var(--color-bg, #0C0C0C)',
  accent: 'var(--color-bg-accent, #131313)',
  heading: 'var(--color-heading, #D6D1CE)',
  body: 'var(--color-body, #E6E1DE)',
  detail: 'var(--color-detail, #9B9A9A)',
  btn: 'var(--color-btn-bg, #9B9A9A)',
  border: 'rgba(155,154,154,0.18)',
}
const HEADING_FONT = "var(--font-heading, Archivo, sans-serif)"
const BODY_FONT = "var(--font-body, 'Roboto Mono', monospace)"
const PAD_X = 'clamp(1.25rem, 5vw, 5rem)'

// Palette match with Rising Roots: the reference alternates bone sections with
// olive and deep-olive bands that carry cream words. A band is a section
// background that is a theme colour (the button colour, and the button hover
// colour, which is the deep olive), so it follows /design. Inside a band the
// words and the button flip to light by overriding the colour variables the
// blocks already read. The section itself gets only --color-bg (set to the band
// colour, resolved before the buttons are overridden) so a button label reads
// as the band colour on a cream button.
const BAND_OLIVE = 'var(--color-btn-bg, #6F6950)'
const BAND_DEEP = 'var(--color-btn-hover, #2E2A19)'
const CREAM = 'var(--color-btn-text, #ECE9E0)'
// The menu bar lies over the top of a title box, so its words never start higher than this. On a
// short screen the box grows instead. A centred box keeps the same room below, to stay centred.
const HERO_NAV_ROOM = '7rem'
// Detected by the theme colour's name, not the whole stored string, so a page
// saved before the fallback hex changed still counts as a band.
const isBand = (background?: string) => typeof background === 'string' && /^var\(--color-btn-(bg|hover)\b/.test(background)
// On the element that carries the band background. --color-bg becomes the band
// colour (what a button label should be), and --band-cream pins the cream here,
// before the wrapper below re-points the button variables, so nothing resolves
// in a circle.
function bandGround(background?: string): React.CSSProperties {
  if (!isBand(background)) return {}
  // --band-edge is the colour the band fades into at its top and bottom (see globals.css):
  // a deep band sits inside olive (the About band above it, the footer below), an olive
  // band sits on the page ground.
  const edge = /^var\(--color-btn-hover\b/.test(background as string) ? BAND_OLIVE : 'var(--color-ground, #E4E2D8)'
  return { '--color-bg': background, '--band-cream': CREAM, '--band-edge': edge } as React.CSSProperties
}
// On the element that wraps the section's words and button. Besides the words,
// the button flips (cream button, band-coloured label: the Contact and Inquiry
// forms, Live Services and Email Signup label theirs with --color-btn-text) and
// card and field surfaces darken so cream words stay readable on them.
function bandText(background?: string): React.CSSProperties {
  if (!isBand(background)) return {}
  return {
    '--color-heading': 'var(--band-cream)',
    '--color-body': 'var(--band-cream)',
    // The page's error red is mixed from its dark text colour, unreadable on a band.
    '--color-error': 'var(--band-cream)',
    // Full cream: the small eyebrow lines use this, and a 92 percent mix measured 3.6 to 1 on olive.
    '--color-detail': 'var(--band-cream)',
    '--color-btn-bg': 'var(--band-cream)',
    '--color-btn-text': 'var(--color-bg)',
    '--color-btn-hover': 'color-mix(in srgb, var(--band-cream) 85%, white)',
    '--color-bg-accent': 'color-mix(in srgb, var(--color-bg) 85%, black)',
  } as React.CSSProperties
}
// The dark wash over a photograph: the palette overlay colour (deep olive on
// the live theme) scaled to the alpha the design wants, never neutral black.
// The percentage is capped at 100, and every wash carries a plain rgba fallback
// for browsers without color-mix (a declaration they cannot parse is dropped,
// which would otherwise remove the wash altogether). The fallback has to be a
// background image too, so the color-mix image replaces it: a fallback colour
// stays underneath and the wash is painted twice. Note the alpha follows the
// overlay colour's own alpha, set in /design.
const SCRIM_FALLBACK = '46,42,25'
const scrimColor = (alpha: number) =>
  `color-mix(in srgb, var(--color-bg-overlay, rgba(${SCRIM_FALLBACK},0.76)) ${Math.min(100, Math.round((alpha / 0.76) * 100))}%, transparent)`
const plainScrim = (alpha: number) => `rgba(${SCRIM_FALLBACK},${Math.min(1, alpha)})`
function scrimStyle(alpha: number): React.CSSProperties {
  return {
    background: `linear-gradient(${plainScrim(alpha)}, ${plainScrim(alpha)})`,
    backgroundImage: `linear-gradient(${scrimColor(alpha)}, ${scrimColor(alpha)})`,
  }
}
function scrimGradient(from: number, to: number): React.CSSProperties {
  return {
    background: `linear-gradient(to top, ${plainScrim(from)}, ${plainScrim(to)})`,
    backgroundImage: `linear-gradient(to top, ${scrimColor(from)}, ${scrimColor(to)})`,
  }
}

// Vertical spacing presets for the shared Section wrapper.
const SPACING: Record<string, string> = {
  none: '0',
  compact: 'clamp(1.5rem, 3vw, 2.75rem)',
  normal: 'clamp(2.75rem, 6vw, 5.5rem)',
  spacious: 'clamp(4.5rem, 9vw, 8.5rem)',
  // Room for a background photo to read as a picture, not a strip (Rising Roots closing section).
  tall: 'clamp(7rem, 18.5vw, 15rem)',
}

// Responsive visibility (TYN-229). Blocks already reflow (flex-wrap + grid
// auto-fit), so the missing per-breakpoint capability is showing/hiding a
// section per device. Two utility classes injected once at the root drive it;
// the breakpoint is 640px (phones). Using classes (not inline styles) is the
// only way to attach a media query, and it renders identically in the editor
// and on the public page.
const MOBILE_MAX = 640
const RESPONSIVE_CSS = `
@media (max-width:${MOBILE_MAX}px){.pk-hide-mobile{display:none !important}}
@media (min-width:${MOBILE_MAX + 1}px){.pk-hide-desktop{display:none !important}}
@media (max-width:${MOBILE_MAX}px){.pk-signup{grid-template-columns:1fr !important}}
@media (max-width:${MOBILE_MAX}px){.pk-cols-grid{grid-template-columns:repeat(2,minmax(0,1fr)) !important}.pk-cols-flow{column-count:2 !important}}
`

// Step 5, item 3: builder button hover. btnStyle() is inline, and an inline style
// cannot carry :hover, so every builder button also wears the pk-btn class (see
// btnProps) and this rule is injected once at the root. The colour change uses the
// theme hover colour (/design) and beats the inline background with !important; it
// also fires on keyboard focus. The small lift and the ease only run where hover
// exists, when the visitor has not asked for less motion, and when the /design
// "Enable animations" switch is on; otherwise the colour simply changes at once.
// "Scroll overlap": everything after a pinned section has to be positioned, or the
// pinned section paints over it, and needs a ground, or its words show through.
// :where keeps this weaker than any block's own background. A pinned section is
// also full screen tall (100svh: the screen as first seen on a phone).
const PANE_CSS = `
:where([data-pin]~*){position:relative;background-color:var(--color-bg)}
.pk-pin{min-height:100vh !important}
@supports (height:100svh){.pk-pin{min-height:100svh !important}}
.pk-pin-center{display:flex;flex-direction:column;justify-content:center}
@media (min-width:${MOBILE_MAX + 1}px){.pk-pin-desktop{min-height:100vh !important}@supports (height:100svh){.pk-pin-desktop{min-height:100svh !important}}}
@media (max-width:${MOBILE_MAX}px){.pk-pin-desktop{position:relative !important;top:auto !important}}
@supports (height:100svh){.pk-canvas-full{height:100svh !important}}
`
// "Desktop only" lets go on a phone, where the section keeps its own height.
type ScrollOverlap = boolean | 'desktop'
const pinClass = (scrollOverlap: ScrollOverlap | undefined, ...classes: (string | undefined)[]) =>
  [...classes, scrollOverlap === 'desktop' ? 'pk-pin-desktop' : scrollOverlap ? 'pk-pin' : undefined].filter(Boolean).join(' ') || undefined

const BUTTON_CSS = `
.pk-btn:hover,.pk-btn:focus-visible{background:var(--color-btn-hover, #807F7F) !important}
@media (hover:hover) and (prefers-reduced-motion:no-preference){
html:not([data-animations="off"]) .pk-btn{transition:background-color var(--motion-fast, 0.2s) var(--ease, ease-out),transform var(--motion-fast, 0.2s) var(--ease, ease-out)}
html:not([data-animations="off"]) .pk-btn:hover{transform:translateY(-2px)}
}
`

// A "Full screen" hero is stored as the inline value 100vh. On a phone that is the tall
// viewport (address bar hidden), so a bottom-anchored headline and button sit under the
// browser toolbar until the visitor scrolls. The Hero block marks that option with
// pk-vh-full and this upgrades it to 100svh (the viewport as first seen) wherever the
// browser knows the unit; an inline 100svh would collapse the hero in one that does not.
// The Brand + tagline hero sets the wordmark and the tagline side by side with a hairline
// rule between them; on a phone they stack and the rule turns sideways (inline styles
// cannot carry a media query, hence !important on the rule's own inline values).
const HERO_CSS = `
@supports (height:100svh){.pk-vh-full{min-height:100svh !important}}
@media (max-width:760px){
.pk-hero-brand{flex-direction:column;text-align:center}
.pk-hero-brand-rule{width:3rem !important;height:1px !important;align-self:center !important}
.pk-hero-brand-tagline{text-align:center !important}
}
.pk-hero-portrait-photo{display:block;width:var(--pk-portrait);aspect-ratio:369/514;object-fit:cover;margin:0 auto}
.pk-hero-portrait-labels{position:absolute;left:0;right:0;top:calc(100% - var(--pk-overhang) + 1.25rem);display:flex;justify-content:space-between}
.pk-hero-portrait-labels>span{width:calc(50% - var(--pk-portrait) / 2);padding:0 1rem;box-sizing:border-box;text-align:center}
@media (max-width:760px){
.pk-hero-portrait-labels{position:static;justify-content:center;flex-direction:column;align-items:center;gap:.5rem;margin-top:1.25rem}
.pk-hero-portrait-labels>span{width:auto}
}
`

// Editorial bleed/offset for Split Image + Text (issue 5). The image runs off
// the canvas edge and sits off the section baseline, which is what stops a run
// of alternating rows reading as a stack of equal boxes.
//
// Classes rather than inline styles for two reasons: the effect MUST switch
// off once the columns stack, and inline styles cannot carry a media query.
// Below the stack point a negative outer margin would drag the image (and the
// page) sideways, so every rule here is gated above it.
//
// Horizontal overflow is contained by `html, body { overflow-x: clip }` in
// app/(site)/globals.css. Deliberately NOT clipped on the section itself:
// that would also crop the vertical offset, which is the point of the effect.
const BLEED_MIN = 900
const EDITORIAL_CSS = `
@media (min-width:${BLEED_MIN}px){
.pk-bleed-left-small{margin-left:-2vw}
.pk-bleed-left-medium{margin-left:-5vw}
.pk-bleed-left-large{margin-left:-9vw}
.pk-bleed-right-small{margin-right:-2vw}
.pk-bleed-right-medium{margin-right:-5vw}
.pk-bleed-right-large{margin-right:-9vw}
.pk-offset-up{margin-top:-4vw;margin-bottom:4vw}
.pk-offset-down{margin-top:4vw;margin-bottom:-4vw}
}
`

// Taped-photo treatment (TYN-233): an editorial "scrapbook" look where each
// photo sits on a cream mat with a strip of translucent washi tape at the top.
// Tape strips are pseudo-elements, which inline styles can't express, so the
// rules live in the root-injected stylesheet. They carry z-index:3 so both strips lie
// on top of the photo whatever the photo's own styling (a filtered image is a stacking
// context and would otherwise cover the ::before strip). Per-photo rotation is applied
// inline (alternating) so the grid feels hand-placed, not mechanical.
const TAPE_CSS = `
.pk-taped{position:relative;background:var(--tape-mat);padding:0.7rem 0.7rem 1.1rem;box-shadow:var(--tape-shadow);transition:transform .25s ease}
.pk-taped:hover{transform:rotate(0deg) scale(1.015) !important;z-index:2}
.pk-taped img{display:block;width:100%;height:auto}
.pk-taped::before,.pk-taped::after{content:'';position:absolute;top:-0.55rem;width:4.5rem;height:1.4rem;background:var(--tape-color);box-shadow:0 1px 2px rgba(0,0,0,0.18);backdrop-filter:blur(1px);z-index:3}
.pk-taped::before{left:0.6rem;transform:rotate(-32deg)}
.pk-taped::after{right:0.6rem;transform:rotate(32deg)}
`

// Polaroid-photo treatment (TYN-309): a classic instant-photo frame - thick
// cream mat with extra depth at the bottom, no tape strips. Shares the same
// mat color token as the taped style for brand consistency.
const POLAROID_CSS = `
.pk-polaroid{position:relative;background:var(--tape-mat, #f4efe8);padding:0.65rem 0.65rem 2.75rem;box-shadow:0 10px 24px rgba(0,0,0,0.35);transition:transform .25s ease}
.pk-polaroid:hover{transform:rotate(0deg) scale(1.015) !important;z-index:2}
.pk-polaroid img{display:block;width:100%;height:auto}
`

// FreeformSection (TYN-355): in the EDITOR only, Puck wraps every slot child
// in its own `position:relative` div (for hover/overlay tracking) with no
// explicit height - since that wrapper's only content is a position:absolute
// element (taken out of flow), the wrapper collapses to 0 height, which
// breaks percent-based `top`/`height` on freeform elements (percentages need
// an ancestor with a definite height to resolve against - `left`/`width`
// happen to still work since block-level width defaults to 100% of the
// parent regardless of content). Forcing the dropzone and each wrapper to
// `position:absolute;inset:0` makes each one exactly fill the FreeformSection
// canvas div (which does have an explicit height), so a freeform element's own
// percent left/top/width/height resolves correctly again. `[data-puck-dropzone]`/
// `[data-puck-component]` attributes only exist in the editor's DOM - the
// public RSC render (`@measured/puck/rsc`) renders slot children directly with
// no such wrapper - so this rule is inert (never matches) on the live site.
// Because every wrapper then covers the whole canvas, each one would catch every click and
// hover and only the top element could be reached. So the wrapper lets pointer events pass
// through and only the element inside it (its direct child) takes them; Puck's own listeners
// on the wrapper still fire, since events from the element bubble up to it. The same stretch
// makes Puck size each element's overlay to the whole canvas, which FreeformElementToolbar
// shrinks back to the element's own box.
// Puck's own stylesheet makes the wrapper the only thing that takes clicks
// (`[data-puck-component]{pointer-events:auto !important}` and `[data-puck-component] *{pointer-events:none}`),
// so the wrapper rule above has to be important too, and the element needs an explicit auto.
const FREEFORM_CSS = `
.freeform-canvas > [data-puck-dropzone]{position:absolute !important;inset:0}
.freeform-canvas > [data-puck-dropzone] > [data-puck-component]{position:absolute !important;inset:0;pointer-events:none !important}
.freeform-canvas > [data-puck-dropzone] > [data-puck-component] > *{pointer-events:auto}
.freeform-canvas:has([data-freeform-photo]) [data-freeform-text="auto"],.freeform-canvas[data-freeform-backdrop] [data-freeform-text="auto"]{color:#ECE9E0 !important}
`
// Detects a YouTube/Vimeo URL and extracts its video ID so it can be rendered
// as a proper embed iframe; anything else is treated as a direct video file
// URL and rendered with a native <video> element (the security policy in
// next.config.mjs only plays files stored with this site).
function parseVideoEmbed(url: string): { type: 'youtube' | 'vimeo' | 'file'; id?: string; privacyCode?: string } | null {
  if (!url) return null
  const yt = url.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/))([\w-]+)/)
  if (yt) return { type: 'youtube', id: yt[1] }
  // Plain, player, channel and group addresses. An unlisted video carries a private code,
  // after the number or as ?h=, and will not play without it.
  const vimeo = url.match(/vimeo\.com\/(?:video\/|channels\/[\w-]+\/|groups\/[\w-]+\/videos\/)?(\d+)(?:\/([\da-f]+))?/i)
  if (vimeo) return { type: 'vimeo', id: vimeo[1], privacyCode: vimeo[2] ?? url.match(/[?&]h=([\da-f]+)/i)?.[1] }
  return { type: 'file' }
}

// The player address for a YouTube or Vimeo video.
function playerSrc(embed: { type: string; id?: string; privacyCode?: string }, autoplay: boolean, loop: boolean, muted: boolean): string {
  if (embed.type === 'youtube') {
    return `https://www.youtube.com/embed/${embed.id}?${autoplay ? `autoplay=1&mute=${muted ? 1 : 0}&` : ''}${loop ? `loop=1&playlist=${embed.id}&` : ''}`
  }
  return `https://player.vimeo.com/video/${embed.id}?${embed.privacyCode ? `h=${embed.privacyCode}&` : ''}${autoplay ? 'autoplay=1&' : ''}${loop ? 'loop=1&' : ''}${muted ? 'muted=1&' : ''}`
}

// Simple brand-icon paths for the Social Links block (TYN-334). Instagram
// and TikTok match the same marks already used in the site footer
// (components/Footer/Footer.tsx) for visual consistency.
const SOCIAL_ICON_PATHS: Record<string, string> = {
  instagram: 'M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z',
  facebook: 'M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.879v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.892h-2.33v6.987C18.343 21.128 22 16.991 22 12z',
  tiktok: 'M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 0 0-.79-.05 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.33-6.34V8.69a8.22 8.22 0 0 0 4.82 1.55V6.79a4.85 4.85 0 0 1-1.05-.1z',
  pinterest: 'M12 2C6.477 2 2 6.477 2 12c0 4.237 2.636 7.855 6.356 9.312-.088-.791-.167-2.005.035-2.868.182-.78 1.172-4.97 1.172-4.97s-.299-.6-.299-1.486c0-1.39.806-2.428 1.809-2.428.852 0 1.264.64 1.264 1.408 0 .858-.546 2.14-.828 3.33-.236.996.499 1.807 1.481 1.807 1.777 0 3.144-1.874 3.144-4.579 0-2.394-1.72-4.068-4.177-4.068-2.845 0-4.515 2.135-4.515 4.34 0 .859.331 1.781.744 2.281a.3.3 0 0 1 .069.287c-.076.316-.244.996-.277 1.135-.043.183-.143.222-.33.134-1.234-.575-2.005-2.379-2.005-3.828 0-3.118 2.265-5.983 6.53-5.983 3.428 0 6.093 2.443 6.093 5.708 0 3.406-2.148 6.148-5.13 6.148-1.002 0-1.944-.52-2.266-1.135l-.616 2.35c-.223.858-.826 1.933-1.229 2.588A10 10 0 1 0 12 2z',
}

function SocialIcon({ platform, size, color }: { platform: string; size: number; color: string }) {
  const path = SOCIAL_ICON_PATHS[platform]
  if (!path) return null
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color} aria-hidden="true">
      <path d={path} />
    </svg>
  )
}

// A typed address as a link out: "instagram.com/name" on its own would point at this site.
function outsideLink(typed: unknown): string {
  const address = typeof typed === 'string' ? typed.trim() : ''
  if (!address || /^[a-z][a-z\d+.-]*:/i.test(address)) return address
  return `https://${address.replace(/^\/+/, '')}`
}

// The filled-in networks of either Social Links block, in a fixed order.
function socialLinkList(props: Record<string, unknown>) {
  return [
    ['instagram', 'Instagram'],
    ['facebook', 'Facebook'],
    ['tiktok', 'TikTok'],
    ['pinterest', 'Pinterest'],
  ]
    .map(([platform, label]) => ({ platform, label, href: outsideLink(props[`${platform}Url`]) }))
    .filter((link) => link.href)
}

function visClass(hideOnMobile?: boolean, hideOnDesktop?: boolean): string | undefined {
  const c = []
  if (hideOnMobile) c.push('pk-hide-mobile')
  if (hideOnDesktop) c.push('pk-hide-desktop')
  return c.length ? c.join(' ') : undefined
}

// Shared percent-of-canvas positioning for freeform elements (TYN-355) - x/y/
// width/height/rotate are never exposed as sidebar fields (see TextElement's
// comment), only set by dragging/resizing on the canvas via
// FreeformElementToolbar, so every element applies this the same way.
function freeformStyle(x: number, y: number, width: number, height: number, rotate: number): React.CSSProperties {
  return { position: 'absolute', left: `${x}%`, top: `${y}%`, width: `${width}%`, height: `${height}%`, transform: rotate ? `rotate(${rotate}deg)` : undefined }
}
const freeformPositionDefaults = { x: 8, y: 8, width: 40, height: 30, rotate: 0 }

// Per-block device-visibility controls, spread into every block's fields.
const responsiveFields = {
  hideOnMobile: { type: 'radio' as const, label: 'Show on phones', options: [ { label: 'Show', value: false }, { label: 'Hide', value: true } ] },
  hideOnDesktop: { type: 'radio' as const, label: 'Show on desktop', options: [ { label: 'Show', value: false }, { label: 'Hide', value: true } ] },
}
const responsiveDefaults = { hideOnMobile: false, hideOnDesktop: false }

// Shared section wrapper: applies the per-section Background + Spacing controls
// so every content block has consistent, Pixieset-style design options.
// backgroundImage/backgroundFade (TYN-305) layer a user-picked, dimmed photo
// behind the content instead of/under the flat background color.
function Section({ background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, stagger, spacing, bleed, className, children }: { bleed?: boolean; background?: string; stagger?: boolean; backgroundImage?: string; backgroundFade?: string; scrollFadeIn?: boolean; scrollOverlap?: ScrollOverlap; photoMovement?: PhotoMovement; textFadeUp?: boolean; spacing?: string; className?: string; children?: ReactNode }) {
  const padY = SPACING[spacing ?? 'normal'] ?? SPACING.normal
  const bg = background && background !== 'transparent' ? background : undefined
  const fade = backgroundFade ? Number(backgroundFade) : 0.55
  const bgImageStyle: React.CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }
  // TYN-304: a "Scroll overlap" section catches and stays put while the sections
  // after it slide up over it, the Rising Roots window pane. It takes no z-index:
  // later sections cover it by coming later (see PANE_CSS).
  return (
    <section className={pinClass(scrollOverlap, className, scrollOverlap ? 'pk-pin-center' : undefined)} data-pin={scrollOverlap ? '' : undefined} style={{ position: scrollOverlap ? 'sticky' : 'relative', top: scrollOverlap ? 0 : undefined, background: bg, overflow: backgroundImage ? 'clip' : undefined, ...bandGround(background) }}>
      {scrollOverlap && <PinOffset />}
      {backgroundImage && (
        <>
          <ParallaxLayer level={photoMovement}>
            {scrollFadeIn ? (
              <ScrollFadeImage src={backgroundImage} style={bgImageStyle} />
            ) : (
              <PageImage decorative src={backgroundImage} alt="" style={bgImageStyle} />
            )}
          </ParallaxLayer>
          <div style={{ position: 'absolute', inset: 0, ...scrimStyle(fade) }} />
        </>
      )}
      {/* TYN-358: blocks saved before the control existed have no value, which
          counts as on; only an explicit "Off" switches the fade-up off. */}
      <div style={{ position: 'relative', padding: bleed ? 0 : `${padY} ${PAD_X}`, ...bandText(background) }}><FadeUp enabled={textFadeUp !== false} stagger={stagger}>{children}</FadeUp></div>
    </section>
  )
}

const eyebrowStyle: React.CSSProperties = {
  fontFamily: BODY_FONT,
  fontSize: '0.72rem',
  letterSpacing: '0.18em',
  textTransform: 'uppercase',
  color: C.detail,
  margin: '0 0 0.75rem',
}
// Hero text over the photograph. The hero's overlay is always dark, so the
// theme heading and body colours (olive, near-black on the light theme) vanish
// into it; the text is light instead, like the corner labels below.
const HERO_TEXT = '#ECE9E0'
const HERO_TEXT_SOFT = 'rgba(236,233,224,0.86)'
// Hero corner labels. Light rather than C.detail because they always sit over
// the hero photograph, never over the page ground.
const cornerLabelStyle: React.CSSProperties = {
  fontFamily: BODY_FONT,
  fontSize: '0.6rem',
  letterSpacing: '0.22em',
  textTransform: 'uppercase',
  color: 'rgba(236,233,224,0.82)',
  whiteSpace: 'pre-wrap',
}
// Section headings: Rising Roots sets them at 48px with a 1.2 line height at desktop width.
// 3.75vw is 48px at the 1278px it was measured at, capped at 3rem. Smaller headings (card
// titles, steps, freeform text boxes) pass their own size.
const SECTION_HEADING_SIZE = 'clamp(1.9rem, 3.75vw, 3rem)'
const headingStyle = (size = SECTION_HEADING_SIZE): React.CSSProperties => ({
  fontFamily: HEADING_FONT,
  fontSize: size,
  // Set inline, not left to the site stylesheet: the editor canvas does not load it, so a
  // heading without its own weight drew bold there.
  fontWeight: 'var(--heading-weight, 400)',
  lineHeight: 1.2,
  color: C.heading,
  margin: 0,
})
// Her away message above a form, on public pages only (resolveBlockData.ts supplies it).
function AwayNotice({ text }: { text?: string | null }) {
  if (!text) return null
  return (
    <p role="note" aria-label="Availability notice" style={{ margin: '0 0 2rem', padding: '1rem 1.25rem', border: `1px solid ${C.border}`, color: C.heading, textAlign: 'center', lineHeight: 1.6 }}>
      {text}
    </p>
  )
}

function btnStyle(): React.CSSProperties {
  return {
    display: 'inline-block',
    marginTop: '1.5rem',
    padding: '0.75rem 2rem',
    background: C.btn,
    color: C.bg,
    textDecoration: 'none',
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
    fontSize: '0.78rem',
    fontFamily: BODY_FONT,
    borderRadius: 'var(--btn-radius, 2px)',
  }
}

// The props every builder button spreads: the inline look plus the hover class.
// `extra` is for the few per-site tweaks (alignment, margin) on top of the look.
function btnProps(extra: React.CSSProperties = {}): { className: string; style: React.CSSProperties } {
  return { className: 'pk-btn', style: { ...btnStyle(), ...extra } }
}

const alignField = {
  type: 'radio' as const,
  label: 'Alignment',
  options: [
    { label: 'Left', value: 'left' },
    { label: 'Center', value: 'center' },
  ],
}

// For headings and text: long passages read best left-aligned, even in the middle of the page.
const textAlignField = {
  ...alignField,
  options: [...alignField.options, { label: 'Centered column, left text', value: 'column' }],
}

function textColumnStyle(align?: 'left' | 'center' | 'column'): React.CSSProperties {
  if (align !== 'center' && align !== 'column') return { textAlign: align }
  return { margin: '0 auto', maxWidth: '70ch', textAlign: align === 'center' ? 'center' : 'left' }
}

// Custom field: pick an image from the photo library (TYN-220).
const imageField = (label: string) => ({
  type: 'custom' as const,
  label,
  render: ({ value, onChange }: any) => <ImagePickerField value={value} onChange={onChange} />,
})

// Custom field: "Change Layout" thumbnail picker (TYN-329). All layout
// options for a block share the same content fields, so switching never
// discards anything the user typed in.
const layoutField = (options: LayoutOption[]) => ({
  type: 'custom' as const,
  label: 'Layout',
  render: ({ value, onChange }: any) => <LayoutVariantField value={value} onChange={onChange} options={options} />,
})

// Small hand-drawn CSS diagrams for the layout thumbnails - see
// LayoutVariantField.tsx for why these aren't real screenshots.
const diagramBar = (style: React.CSSProperties): React.CSSProperties => ({ position: 'absolute', background: '#9b9a9a', borderRadius: 1, ...style })
const HERO_LAYOUT_OPTIONS: LayoutOption[] = [
  {
    value: 'bottom',
    label: 'Bottom-aligned',
    preview: (
      <>
        <div style={{ position: 'absolute', inset: 0, background: '#2a2a2a' }} />
        <div style={diagramBar({ left: 6, bottom: 6, width: 28, height: 4 })} />
        <div style={diagramBar({ left: 6, bottom: 13, width: 20, height: 6, opacity: 0.6 })} />
      </>
    ),
  },
  {
    value: 'centered',
    label: 'Centered',
    preview: (
      <>
        <div style={{ position: 'absolute', inset: 0, background: '#2a2a2a' }} />
        <div style={diagramBar({ left: '50%', top: 16, width: 24, height: 6, opacity: 0.6, transform: 'translateX(-50%)' })} />
        <div style={diagramBar({ left: '50%', top: 24, width: 30, height: 4, transform: 'translateX(-50%)' })} />
      </>
    ),
  },
  {
    value: 'brand',
    label: 'Brand + tagline',
    preview: (
      <>
        <div style={{ position: 'absolute', inset: 0, background: '#2a2a2a' }} />
        <div style={diagramBar({ left: 8, top: 20, width: 26, height: 7 })} />
        <div style={diagramBar({ left: 38, top: 16, width: 1, height: 15, opacity: 0.8 })} />
        <div style={diagramBar({ left: 42, top: 19, width: 16, height: 3, opacity: 0.6 })} />
        <div style={diagramBar({ left: 42, top: 25, width: 12, height: 3, opacity: 0.6 })} />
      </>
    ),
  },
  {
    value: 'portrait',
    label: 'Title over portrait',
    preview: (
      <>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '68%', background: '#2a2a2a' }} />
        <div style={diagramBar({ left: '50%', top: 14, width: 16, height: 22, transform: 'translateX(-50%)' })} />
        <div style={diagramBar({ left: '50%', top: 8, width: 30, height: 4, opacity: 0.6, transform: 'translateX(-50%)' })} />
      </>
    ),
  },
  {
    value: 'split',
    label: 'Split',
    preview: (
      <>
        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '50%', background: '#2a2a2a' }} />
        <div style={diagramBar({ left: 36, top: 14, width: 22, height: 4 })} />
        <div style={diagramBar({ left: 36, top: 21, width: 18, height: 4, opacity: 0.6 })} />
        <div style={diagramBar({ left: 36, top: 28, width: 14, height: 5, opacity: 0.9 })} />
      </>
    ),
  },
]
const SPLIT_LAYOUT_OPTIONS: LayoutOption[] = [
  {
    value: 'side-by-side',
    label: 'Side by side',
    preview: (
      <>
        <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '50%', background: '#2a2a2a' }} />
        <div style={diagramBar({ left: 36, top: 14, width: 22, height: 4 })} />
        <div style={diagramBar({ left: 36, top: 21, width: 18, height: 4, opacity: 0.6 })} />
      </>
    ),
  },
  {
    value: 'overlay',
    label: 'Image overlay',
    preview: (
      <>
        <div style={{ position: 'absolute', inset: 0, background: '#2a2a2a' }} />
        <div style={diagramBar({ left: 6, bottom: 6, width: 28, height: 4 })} />
        <div style={diagramBar({ left: 6, bottom: 13, width: 20, height: 6, opacity: 0.6 })} />
      </>
    ),
  },
  {
    value: 'stacked',
    label: 'Stacked',
    preview: (
      <>
        <div style={{ position: 'absolute', left: 4, right: 4, top: 4, height: 20, background: '#2a2a2a' }} />
        <div style={diagramBar({ left: '50%', top: 28, width: 24, height: 4, transform: 'translateX(-50%)' })} />
        <div style={diagramBar({ left: '50%', top: 34, width: 32, height: 4, opacity: 0.6, transform: 'translateX(-50%)' })} />
      </>
    ),
  },
  {
    value: 'framed',
    label: 'Framed photo',
    preview: (
      <>
        <div style={{ position: 'absolute', left: 6, top: 6, bottom: 6, width: '30%', background: '#2a2a2a' }} />
        <div style={diagramBar({ left: 32, top: 14, width: 24, height: 4 })} />
        <div style={diagramBar({ left: 32, top: 21, width: 18, height: 4, opacity: 0.6 })} />
      </>
    ),
  },
]
// Fixed column counts for the Masonry/Featured layouts (the Grid layout uses
// CSS auto-fit instead, which doesn't need a fixed count).
const GALLERY_COLS_BY_SIZE: Record<string, number> = { '440px': 2, '300px': 3, '220px': 4 }
const GALLERY_LAYOUT_OPTIONS: LayoutOption[] = [
  {
    value: 'grid',
    label: 'Grid',
    preview: (
      <div style={{ position: 'absolute', inset: 4, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 2 }}>
        {Array.from({ length: 6 }).map((_, i) => <div key={i} style={{ background: '#2a2a2a' }} />)}
      </div>
    ),
  },
  {
    value: 'masonry',
    label: 'Masonry',
    preview: (
      <div style={{ position: 'absolute', inset: 4, display: 'flex', gap: 2 }}>
        <div style={{ flex: 1, background: '#2a2a2a', height: '60%' }} />
        <div style={{ flex: 1, background: '#2a2a2a', height: '100%' }} />
        <div style={{ flex: 1, background: '#2a2a2a', height: '40%' }} />
      </div>
    ),
  },
  {
    value: 'featured',
    label: 'Featured + grid',
    preview: (
      <div style={{ position: 'absolute', inset: 4, display: 'flex', gap: 2 }}>
        <div style={{ flex: 1.4, background: '#2a2a2a' }} />
        <div style={{ flex: 1, display: 'grid', gridTemplateRows: 'repeat(2, 1fr)', gap: 2 }}>
          <div style={{ background: '#2a2a2a' }} />
          <div style={{ background: '#2a2a2a' }} />
        </div>
      </div>
    ),
  },
]

// The colours a Spacer can blend between (see blendSpacer.ts): the ground of the page and the
// section backgrounds above. All follow /design.
const BLEND_OPTIONS = [
  { label: 'None (plain space)', value: 'none' },
  { label: 'Page background', value: 'var(--color-ground, #E4E2D8)' },
  { label: 'Olive band', value: BAND_OLIVE },
  { label: 'Deep olive band', value: BAND_DEEP },
  { label: 'Accent', value: 'var(--color-bg-accent, #131313)' },
  { label: 'Dark', value: 'var(--color-bg, #0C0C0C)' },
]

// Per-section style controls (TYN-221), spread into each content block's fields.
const bgField = {
  type: 'select' as const,
  label: 'Background',
  options: [
    { label: 'None', value: 'transparent' },
    { label: 'Dark', value: 'var(--color-bg, #0C0C0C)' },
    { label: 'Accent', value: 'var(--color-bg-accent, #131313)' },
    { label: 'Olive band', value: BAND_OLIVE },
    { label: 'Deep olive band', value: BAND_DEEP },
  ],
}
// Faded background photo (TYN-305): an optional user-picked image behind the
// section, dimmed by a dark scrim so content stays legible. Placed here (not
// baked into any one block) so Tynnell can add/remove it on any section, on
// any page, alongside the existing flat Background option.
const backgroundImageField = imageField('Background photo (optional)')
const backgroundFadeField = {
  type: 'select' as const,
  label: 'Background photo fade',
  options: [
    { label: 'Light', value: '0.35' },
    { label: 'Medium', value: '0.55' },
    { label: 'Heavy', value: '0.75' },
  ],
}
// TYN-353: reusable scroll-triggered fade-in (grayscale to color) for a
// section's background photo - spread into every block via styleFields, so
// it's available anywhere a background photo can be set, not tied to one
// specific block.
const scrollFadeInField = {
  type: 'radio' as const,
  label: 'Photo fade-in on scroll',
  options: [
    { label: 'Off', value: false },
    { label: 'On', value: true },
  ],
}
// TYN-304: sticky-stack scroll transition, spread into every block via
// styleFields alongside scrollFadeIn - see the Section component for how it
// actually produces the "next section covers this one" effect.
const scrollOverlapField = {
  type: 'radio' as const,
  label: 'Scroll overlap (this section stacks under the next one)',
  options: [
    { label: 'Off', value: false },
    { label: 'On', value: true },
    { label: 'Desktop only', value: 'desktop' },
  ],
}
// TYN-358: Rising Roots parallax - the photo drifts inside its frame as the
// page scrolls. See app/hooks/parallax.ts for the scroll maths.
const photoMovementField = {
  type: 'select' as const,
  label: 'Photo movement on scroll',
  options: [
    { label: 'None', value: 'none' },
    { label: 'Gentle', value: 'gentle' },
    { label: 'Medium', value: 'medium' },
    { label: 'Strong', value: 'strong' },
  ],
}
const textFadeUpField = {
  type: 'radio' as const,
  label: 'Text fades up on scroll',
  options: [
    { label: 'Off', value: false },
    { label: 'On', value: true },
  ],
}
const styleFields = {
  background: bgField,
  backgroundImage: backgroundImageField,
  backgroundFade: backgroundFadeField,
  scrollFadeIn: scrollFadeInField,
  scrollOverlap: scrollOverlapField,
  photoMovement: photoMovementField,
  textFadeUp: textFadeUpField,
  spacing: {
    type: 'select' as const,
    label: 'Spacing',
    options: [
      { label: 'Compact', value: 'compact' },
      { label: 'Normal', value: 'normal' },
      { label: 'Spacious', value: 'spacious' },
      { label: 'Tall (for a background photo)', value: 'tall' },
      { label: 'None', value: 'none' },
    ],
  },
}
// The resolveData loaders in this file serve the editor. Public pages fill the
// same props from the database (resolveBlockData.ts).
//
// Booking-date bounds for the contact and inquiry forms, from the same public
// endpoint the real /contact page used. Gives nothing (an unbounded date input)
// when the lookup fails; the server still enforces the real rules on submit.
async function resolveBookingDates() {
  try {
    const res = await fetch('/api/public-booking-dates')
    if (!res.ok) return { props: {} }
    const data = await res.json()
    return { props: { resolvedMinDate: data.minDate, resolvedMaxDate: data.maxDate } }
  } catch {
    return { props: {} }
  }
}

const styleDefaults = { background: 'transparent', backgroundImage: '', backgroundFade: '0.55', scrollFadeIn: false, scrollOverlap: false, photoMovement: 'gentle', textFadeUp: true, spacing: 'normal' }

// Split Image + Text's three layouts each return their own <section>, so the
// render body lives here and the block's render wraps it in the hide gate.
function renderSplitImageText({ layout, imageUrl, extraPhotos, photoSeconds, imagePosition, eyebrow, heading, body, buttonText, buttonHref, imageBleed, imageOffset, background, backgroundImage, scrollFadeIn, scrollOverlap, photoMovement, hideOnMobile, hideOnDesktop, hideUntilFilled }: any) {
    // With extra photos the frame changes between them by itself with a soft
    // fade, as on Rising Roots. Blank rows are ignored. This replaces the
    // single-photo colour-in effect, since the photos already change.
    const extraUrls = (Array.isArray(extraPhotos) ? extraPhotos : [])
      .map((p: { imageUrl?: string } | undefined) => (p?.imageUrl ?? '').trim())
      .filter(Boolean)
    // `isolation` keeps the slideshow's own stacking inside the frame, under the
    // overlay layout's shading and words.
    const slideshow = imageUrl && extraUrls.length ? (
      <div data-slideshow style={{ position: 'absolute', inset: 0, isolation: 'isolate' }}>
        <ImageSlideshowBlock
          images={[imageUrl, ...extraUrls].map((url) => ({ url }))}
          intervalMs={Math.max(2, Number(photoSeconds) || 3.5) * 1000}
          pauseForReducedMotion
        />
      </div>
    ) : null
    const bg = background && background !== 'transparent' ? background : undefined
    const cls = visClass(hideOnMobile, hideOnDesktop)
    const overlapStyle: React.CSSProperties = scrollOverlap ? { position: 'sticky', top: 0 } : {}
    const pin = scrollOverlap ? '' : undefined
    const pinOffset = scrollOverlap ? <PinOffset /> : null

    if (layout === 'overlay') {
      return (
        <section className={pinClass(scrollOverlap, cls)} data-pin={pin} style={{ position: 'relative', ...overlapStyle, minHeight: '50vh', display: 'flex', alignItems: 'flex-end', overflow: 'hidden' }}>
          {pinOffset}
          {imageUrl ? (
            <ParallaxLayer level={photoMovement}>
              {slideshow ? (
                slideshow
              ) : scrollFadeIn ? (
                <ScrollFadeImage src={imageUrl} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <PageImage src={imageUrl} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
              )}
            </ParallaxLayer>
          ) : (
            <div style={{ position: 'absolute', inset: 0, background: C.accent }} />
          )}
          <div style={{ position: 'absolute', inset: 0, ...scrimGradient(0.75, 0.1) }} />
          <div style={{ position: 'relative', padding: 'clamp(2rem,4vw,3.5rem)', maxWidth: '60ch' }}>
            {eyebrow && <p style={eyebrowStyle}>{eyebrow}</p>}
            {heading?.trim() && <h2 style={headingStyle()}>{heading}</h2>}
            <p style={{ marginTop: '1rem', color: C.body, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{body}</p>
            {buttonText && <a href={buttonHref || '#'} {...btnProps()}>{buttonText}</a>}
          </div>
        </section>
      )
    }

    // Rising Roots "my story": an upright framed photo beside the words, on a
    // colour with an optional photograph showing faintly through it.
    if (layout === 'framed') {
      const frame = (
        <div data-photo-frame style={{ position: 'relative', flex: '0 1 min(33%, 26rem)', minWidth: 'min(100%, 17rem)', aspectRatio: '2 / 3', maxHeight: '75vh', overflow: 'hidden', background: C.accent }}>
          {imageUrl &&
            (slideshow ?? (
              <PageImage src={imageUrl} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
            ))}
        </div>
      )
      const words = (
        <div style={{ position: 'relative', flex: '1 1 340px', maxWidth: '42rem', ...bandText(background) }}>
          {eyebrow && <p style={eyebrowStyle}>{eyebrow}</p>}
          {heading?.trim() && <h2 style={headingStyle()}>{heading}</h2>}
          <p style={{ marginTop: '1rem', color: C.body, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{body}</p>
          {buttonText && <a href={buttonHref || '#'} {...btnProps()}>{buttonText}</a>}
        </div>
      )
      return (
        <section className={pinClass(scrollOverlap, cls)} data-pin={pin} style={{ position: 'relative', ...overlapStyle, display: 'flex', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', justifyContent: 'center', gap: 'clamp(2rem,6vw,5rem)', padding: `5.5rem ${PAD_X} 2.5rem`, overflow: 'hidden', background: bg, ...bandGround(background) }}>
          {pinOffset}
          {backgroundImage && (
            <PageImage decorative src={backgroundImage} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.15 }} />
          )}
          {imagePosition === 'right' ? <>{words}{frame}</> : <>{frame}{words}</>}
        </section>
      )
    }

    if (layout === 'stacked') {
      return (
        <section className={pinClass(scrollOverlap, cls, scrollOverlap ? 'pk-pin-center' : undefined)} data-pin={pin} style={{ ...overlapStyle, background: bg, ...bandGround(background) }}>
          {pinOffset}
          <div style={{ minHeight: '280px', position: 'relative', background: C.accent }}>
            {imageUrl && (
              scrollFadeIn ? (
                <ScrollFadeImage src={imageUrl} style={{ width: '100%', height: '100%', maxHeight: '55vh', objectFit: 'cover', display: 'block' }} />
              ) : (
                <PageImage src={imageUrl} alt="" style={{ width: '100%', height: '100%', maxHeight: '55vh', objectFit: 'cover', display: 'block' }} />
              )
            )}
          </div>
          <div style={{ padding: 'clamp(2rem,4vw,3.5rem)', textAlign: 'center', maxWidth: '65ch', margin: '0 auto', ...bandText(background) }}>
            {eyebrow && <p style={eyebrowStyle}>{eyebrow}</p>}
            {heading?.trim() && <h2 style={headingStyle()}>{heading}</h2>}
            <p style={{ marginTop: '1rem', color: C.body, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{body}</p>
            {buttonText && <a href={buttonHref || '#'} {...btnProps()}>{buttonText}</a>}
          </div>
        </section>
      )
    }

    // Bleed always runs toward the OUTER edge, so it follows imagePosition
    // rather than being a separate direction control: an image on the left
    // bleeds left, on the right bleeds right. A control that let you bleed
    // an image toward the middle of the page would only ever collide with
    // the text column.
    const bleedClass =
      imageBleed && imageBleed !== 'none' ? `pk-bleed-${imagePosition === 'left' ? 'left' : 'right'}-${imageBleed}` : ''
    const offsetClass = imageOffset && imageOffset !== 'none' ? `pk-offset-${imageOffset}` : ''
    const imgCls = [bleedClass, offsetClass].filter(Boolean).join(' ')

    const img = (
      <div className={imgCls} style={{ flex: '1 1 340px', minHeight: '320px', position: 'relative', overflow: photoMovement && photoMovement !== 'none' ? 'hidden' : undefined, background: C.accent }}>
        {imageUrl && (
          <ParallaxLayer level={photoMovement}>
            {slideshow ? (
              slideshow
            ) : scrollFadeIn ? (
              <ScrollFadeImage src={imageUrl} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <PageImage src={imageUrl} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
            )}
          </ParallaxLayer>
        )}
      </div>
    )
    const textColumn = (style: React.CSSProperties) => (
      <div style={{ flex: '1 1 340px', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 'clamp(2rem,4vw,3.5rem)', ...bandText(background), ...style }}>
        {eyebrow && <p style={eyebrowStyle}>{eyebrow}</p>}
        {heading?.trim() && <h2 style={headingStyle()}>{heading}</h2>}
        <p style={{ marginTop: '1rem', color: C.body, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{body}</p>
        {buttonText && <a href={buttonHref || '#'} {...btnProps({ alignSelf: 'flex-start' })}>{buttonText}</a>}
      </div>
    )
    const txt = textColumn({})
    // With "Hide until filled in" on, a section with no photo is just its text,
    // not text beside an empty tinted frame. Off keeps the frame, so saved
    // pages that rely on it do not change.
    if (hideUntilFilled && !imageUrl) {
      return (
        <section className={pinClass(scrollOverlap, cls)} data-pin={pin} style={{ ...overlapStyle, display: 'flex', justifyContent: 'center', background: bg, ...bandGround(background) }}>
          {pinOffset}
          {textColumn({ flex: '0 1 46rem', alignItems: 'flex-start' })}
        </section>
      )
    }
    return (
      <section className={pinClass(scrollOverlap, cls)} data-pin={pin} style={{ ...overlapStyle, display: 'flex', flexWrap: 'wrap', alignItems: 'stretch', background: bg, ...bandGround(background) }}>
        {pinOffset}
        {imagePosition === 'left' ? <>{img}{txt}</> : <>{txt}{img}</>}
      </section>
    )
}

export const config: Config = {
  root: {
    render: ({ children, photoDescriptions }: { children?: ReactNode; photoDescriptions?: Record<string, string> }) => (
      <main style={{ background: C.bg, color: C.body, minHeight: '100%', fontFamily: BODY_FONT }}>
        <style dangerouslySetInnerHTML={{ __html: RESPONSIVE_CSS + PANE_CSS + BUTTON_CSS +HERO_CSS + STAGGER_CSS + EDITORIAL_CSS + TAPE_CSS + POLAROID_CSS + FREEFORM_CSS }} />
        <PhotoDescriptions byAddress={photoDescriptions}>{children}</PhotoDescriptions>
      </main>
    ),
  },

  categories: {
    layout: { title: 'Layout', components: ['SectionHeading', 'Spacer', 'Shape', 'Line', 'SocialLinks', 'FreeformSection'] },
    content: { title: 'Content', components: ['RichText', 'Statement', 'StatsRow', 'TypewriterHeading', 'SplitImageText', 'StickyPanels', 'Services', 'LiveServices', 'SpecialtiesReveal', 'Testimonials', 'LiveTestimonials', 'Accordion', 'ContactFormBlock', 'EmailSignup', 'CTA', 'PathChoice', 'Packages', 'Steps', 'FeatureColumns', 'InquiryForm'] },
    media: { title: 'Media', components: ['Hero', 'PhotoGallery', 'PortfolioGrid', 'AlbumGrid', 'LiveBlog', 'PhotoCarousel', 'ImageGrid', 'FreeformPhotoCanvas', 'FullWidthImage', 'Video', 'Map', 'InstagramFeed', 'TikTokFeed'] },
    // Freeform child elements (TextElement/ImageElement/ButtonElement/ShapeElement)
    // are real registered components (so they can live inside a FreeformSection's
    // `elements` slot) but are only ever inserted via AddElementPanel.tsx, never
    // dragged from the main drawer - `visible: false` keeps this category (and
    // therefore these four components) out of the drawer/"Other" bucket entirely,
    // while still "claiming" them so they don't fall into the auto-generated
    // Other category (confirmed against Puck's ComponentList source, which marks
    // a category's components as matched before checking `category.visible`).
    freeformElements: {
      title: 'Freeform Elements',
      visible: false,
      components: [
        'TextElement', 'ImageElement', 'ButtonElement', 'ShapeElement',
        'VideoElement', 'LineElement', 'ImageCarouselElement', 'ImageGridElement', 'ImageSlideshowElement',
        'ContactFormElement', 'MapElement', 'SocialLinksElement', 'InstagramFeedElement', 'AccordionElement', 'TypewriterTextElement',
      ],
    },
  },

  components: {
    // ---------------------------------------------------------------- Hero
    Hero: {
      label: 'Hero',
      fields: {
        // TYN-329: layout options share every field below, so switching
        // layouts never discards content. In the Split layout, the
        // Alignment field repurposes to "which side the image sits on"
        // (Left = image left, Center = image right) since a 2-up layout
        // has no meaningful center option of its own.
        layout: layoutField(HERO_LAYOUT_OPTIONS),
        eyebrow: { type: 'text', label: 'Eyebrow (small label)' },
        heading: { type: 'text', label: 'Heading' },
        subheading: { type: 'textarea', label: 'Subheading' },
        imageUrl: imageField('Background image (the portrait, in Title over portrait)'),
        // Portrait layout only: imageUrl is the photo in front, this is the darkened one behind it.
        bandImageUrl: imageField('Photo behind the portrait (Title over portrait, optional)'),
        height: {
          type: 'select',
          label: 'Height (not used by Title over portrait)',
          options: [
            { label: 'Full screen', value: '100vh' },
            { label: 'Tall', value: '80vh' },
            { label: 'Medium', value: '60vh' },
            { label: 'Short', value: '45vh' },
          ],
        },
        backgroundBehavior: {
          type: 'radio',
          label: 'Background behavior (Bottom-aligned/Centered only)',
          options: [
            { label: 'Scrolls with page', value: 'scroll' },
            { label: 'Stays fixed (parallax)', value: 'fixed' },
          ],
        },
        // Step 5: the photo drifts as the page scrolls. Not applied on top of
        // "Stays fixed", which is already its own parallax.
        photoMovement: photoMovementField,
        align: alignField,
        buttonText: { type: 'text', label: 'Button text (optional)' },
        buttonHref: { type: 'text', label: 'Button link' },
        // Corner labels pinned to the bottom of the hero. These belong to the
        // hero rather than the site chrome: on a promoted page the hero IS a
        // block, so anchoring them in the layout would mean guessing where it
        // ends. Blank by default, so nothing appears unless filled in.
        cornerLeft: { type: 'text', label: 'Bottom-left label (optional)' },
        cornerRight: { type: 'text', label: 'Bottom-right label (optional)' },
        // Brand + tagline layout only: the big wordmark beside the heading, which
        // becomes the italic tagline. A logo image replaces the wordmark text.
        wordmark: { type: 'text', label: 'Wordmark (Brand + tagline layout)' },
        wordmarkImageUrl: imageField('Wordmark image (Brand + tagline layout, optional)'),
        scrollOverlap: scrollOverlapField,
        ...responsiveFields,
      },
      defaultProps: {
        layout: 'bottom',
        wordmark: '',
        wordmarkImageUrl: '',
        eyebrow: '',
        heading: 'Refined. Editorial. Artful. Lasting.',
        subheading: 'Photos that feel like your favorite memory.',
        imageUrl: '',
        bandImageUrl: '',
        height: '60vh',
        backgroundBehavior: 'scroll',
        photoMovement: 'gentle',
        align: 'left',
        buttonText: '',
        buttonHref: '',
        cornerLeft: '',
        cornerRight: '',
        scrollOverlap: false,
        ...responsiveDefaults,
      },
      render: ({ layout, wordmark, wordmarkImageUrl, eyebrow, heading, subheading, imageUrl, bandImageUrl, height, backgroundBehavior, photoMovement, align, buttonText, buttonHref, cornerLeft, cornerRight, scrollOverlap, hideOnMobile, hideOnDesktop, navHero }: any) => {
        const cls = visClass(hideOnMobile, hideOnDesktop)
        const pin = scrollOverlap ? '' : undefined
        const pinStyle: React.CSSProperties = scrollOverlap ? { position: 'sticky', top: 0 } : {}
        const pinOffset = scrollOverlap ? <PinOffset /> : null
        const fullScreen = height === '100vh' ? 'pk-vh-full' : undefined
        const heroCls = [cls, fullScreen].filter(Boolean).join(' ') || undefined
        if (layout === 'split') {
          const imageLeft = align !== 'center'
          const img = (
            <div className={fullScreen} style={{ flex: '1 1 340px', minHeight: height, position: 'relative', overflow: 'hidden', background: C.accent }}>
              {imageUrl && (
                <ParallaxLayer level={photoMovement}>
                  <PageImage opening={navHero} src={imageUrl} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                </ParallaxLayer>
              )}
            </div>
          )
          const txt = (
            <div style={{ flex: '1 1 340px', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 'clamp(2rem,4vw,3.5rem)' }}>
              {eyebrow && <p style={eyebrowStyle}>{eyebrow}</p>}
              {heading?.trim() && <h1 style={headingStyle('clamp(1.75rem,3.5vw,3rem)')}>{heading}</h1>}
              {subheading && <p style={{ marginTop: '1rem', color: C.body, letterSpacing: '0.06em', fontSize: '0.95rem' }}>{subheading}</p>}
              {buttonText && <a href={buttonHref || '#'} {...btnProps()}>{buttonText}</a>}
            </div>
          )
          return (
            <section className={pinClass(scrollOverlap, cls)} data-pin={pin} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'stretch', ...pinStyle }}>
              {pinOffset}
              {imageLeft ? <>{img}{txt}</> : <>{txt}{img}</>}
            </section>
          )
        }

        // Title over portrait, the reference's inner-page opening: a darkened photo band, the
        // title across the top of a centred portrait that hangs below it, a label either side.
        // Height does not apply: the photo in front sets it.
        if (layout === 'portrait') {
          const band = bandImageUrl || imageUrl
          const overhang = imageUrl ? 'clamp(3rem,10.6vw,8.5rem)' : '0px'
          const sideLabel: React.CSSProperties = { ...eyebrowStyle, margin: 0, color: C.detail }
          return (
            <section className={pinClass(scrollOverlap, cls)} data-nav-hero={navHero && band ? '' : undefined} data-pin={pin} style={{ position: 'relative', paddingBottom: 'clamp(2rem,4vw,3.5rem)', textAlign: 'center', '--pk-portrait': 'clamp(220px,29vw,370px)', '--pk-overhang': overhang, ...pinStyle } as React.CSSProperties}>
              {pinOffset}
              <div style={{ position: 'relative', paddingTop: HERO_NAV_ROOM }}>
                {/* data-nav-edge: the bar turns solid when this passes, not when the whole
                    section does, which also holds a pale strip under the photo. */}
                <div data-nav-edge="" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 'var(--pk-overhang)', overflow: 'hidden', background: 'linear-gradient(135deg,#1a1a1a,#0c0c0c)' }}>
                  {band && (
                    <ParallaxLayer level={photoMovement}>
                      <PageImage opening={navHero} decorative src={band} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                    </ParallaxLayer>
                  )}
                  <div style={{ position: 'absolute', inset: 0, ...scrimStyle(0.7) }} />
                </div>
                {heading?.trim() && <h1 style={{ ...headingStyle('clamp(2.75rem,6.25vw,5rem)'), position: 'relative', zIndex: 1, color: HERO_TEXT, textShadow: '0 1px 18px rgba(12,12,12,0.55)', lineHeight: 1, maxWidth: '12ch', margin: '0 auto -0.4em', padding: '0 1rem' }}>{heading}</h1>}
                <div style={{ position: 'relative', minHeight: imageUrl ? undefined : '6rem' }}>
                  {imageUrl && <PageImage opening={navHero} className="pk-hero-portrait-photo" src={imageUrl} alt="" />}
                </div>
                {(cornerLeft || cornerRight) && (
                  <div className="pk-hero-portrait-labels">
                    <span style={sideLabel}>{cornerLeft}</span>
                    <span style={sideLabel}>{cornerRight}</span>
                  </div>
                )}
              </div>
              {eyebrow && <p style={{ ...eyebrowStyle, marginTop: '2rem' }}>{eyebrow}</p>}
              {subheading && <p style={{ margin: '1.5rem auto 0', maxWidth: '50ch', padding: '0 1rem', color: C.body, fontStyle: 'italic' }}>{subheading}</p>}
              {buttonText && <a href={buttonHref || '#'} {...btnProps()}>{buttonText}</a>}
            </section>
          )
        }

        // Brand + tagline: with a wordmark (text or logo image) the wordmark is the h1 and
        // the heading becomes the italic tagline beside it; with neither it is a plain
        // centred hero.
        const wordmarkText = typeof wordmark === 'string' ? wordmark.trim() : ''
        const brand = layout === 'brand' && Boolean(wordmarkText || wordmarkImageUrl)
        const centered = layout === 'centered' || layout === 'brand'
        return (
          <section className={pinClass(scrollOverlap, heroCls)} data-nav-hero={navHero && imageUrl ? '' : undefined} data-pin={pin} style={{ position: 'relative', minHeight: height, display: 'flex', alignItems: centered ? 'center' : 'flex-end', justifyContent: centered ? 'center' : (align === 'center' ? 'center' : 'flex-start'), overflow: 'hidden', ...pinStyle }}>
            {pinOffset}
            {imageUrl ? (
              backgroundBehavior === 'fixed' ? (
                <div style={{ position: 'absolute', inset: 0, backgroundImage: cssUrl(imageUrl), backgroundSize: 'cover', backgroundPosition: 'center', backgroundAttachment: 'fixed' }} />
              ) : (
                <ParallaxLayer level={photoMovement}>
                  <PageImage opening={navHero} src={imageUrl} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                </ParallaxLayer>
              )
            ) : (
              <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(135deg,#1a1a1a,#0c0c0c)' }} />
            )}
            <div style={{ position: 'absolute', inset: 0, ...(centered ? scrimStyle(0.7) : scrimGradient(0.7, 0.1)) }} />
            <div style={{ position: 'relative', padding: centered ? `${HERO_NAV_ROOM} clamp(1.25rem,5vw,5rem)` : `${HERO_NAV_ROOM} clamp(1.25rem,5vw,5rem) clamp(2rem,5vw,4rem)`, maxWidth: brand ? '100%' : centered ? '70ch' : '60ch', textAlign: centered ? 'center' : align }}>
              {eyebrow && <p style={{ ...eyebrowStyle, color: HERO_TEXT_SOFT }}>{eyebrow}</p>}
              {brand ? (
                <div className="pk-hero-brand" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 'clamp(1.25rem,3vw,2.75rem)' }}>
                  <h1 style={{ margin: 0, fontFamily: HEADING_FONT, fontWeight: 300, textTransform: 'uppercase', letterSpacing: '0.14em', fontSize: 'clamp(2rem,5vw,4rem)', lineHeight: 1.05, color: HERO_TEXT }}>
                    {wordmarkImageUrl ? (
                      <PageImage opening={navHero} src={wordmarkImageUrl} alt={wordmarkText || BUSINESS_NAME} className="no-photo-treatment" style={{ display: 'block', maxWidth: 'min(100%, 26rem)', height: 'auto' }} />
                    ) : (
                      wordmarkText
                    )}
                  </h1>
                  {heading?.trim() && (
                    <>
                      <span className="pk-hero-brand-rule" aria-hidden="true" style={{ alignSelf: 'stretch', width: '1px', background: HERO_TEXT_SOFT, opacity: 0.7 }} />
                      <p className="pk-hero-brand-tagline" style={{ margin: 0, maxWidth: '24ch', textAlign: 'left', fontFamily: 'var(--font-accent, var(--font-heading))', fontStyle: 'italic', fontSize: 'clamp(1.1rem,1.7vw,1.4rem)', lineHeight: 1.6, color: HERO_TEXT }}>{heading}</p>
                    </>
                  )}
                </div>
              ) : (
                heading?.trim() && <h1 style={{ ...headingStyle('clamp(2rem,5vw,3.75rem)'), color: HERO_TEXT }}>{heading}</h1>
              )}
              {subheading && <p style={{ marginTop: '1rem', color: HERO_TEXT_SOFT, letterSpacing: '0.06em', fontSize: '0.95rem' }}>{subheading}</p>}
              {buttonText && <a href={buttonHref || '#'} {...btnProps()}>{buttonText}</a>}
            </div>

            {/* Corner labels sit above the overlay but outside the text
                column, pinned to the hero's own bottom edge. Rendered only
                when filled in, so an empty field costs nothing. */}
            {(cornerLeft || cornerRight) && (
              <div
                className="pk-hero-corners"
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: 0,
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '1rem',
                  padding: 'clamp(1rem,2.5vw,1.75rem) clamp(1.25rem,5vw,5rem)',
                  pointerEvents: 'none',
                }}
              >
                <span style={cornerLabelStyle}>{cornerLeft}</span>
                <span style={{ ...cornerLabelStyle, textAlign: 'right' }}>{cornerRight}</span>
              </div>
            )}
          </section>
        )
      },
    },

    // ------------------------------------------------------ SectionHeading
    SectionHeading: {
      label: 'Section Heading',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow (small label)' },
        heading: { type: 'text', label: 'Heading' },
        subtext: { type: 'textarea', label: 'Subtext (optional)' },
        align: textAlignField,
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: { eyebrow: 'My Work', heading: 'A Section Heading', subtext: '', align: 'center', ...styleDefaults, ...responsiveDefaults },
      render: ({ eyebrow, heading, subtext, align, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop }: any) => (
        <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
          <div style={textColumnStyle(align)}>
            {eyebrow && <p style={eyebrowStyle}>{eyebrow}</p>}
            {heading?.trim() && <h2 style={headingStyle()}>{heading}</h2>}
            {subtext && <p style={{ marginTop: '1rem', color: C.detail, lineHeight: 1.7 }}>{subtext}</p>}
          </div>
        </Section>
      ),
    },

    // -------------------------------------------------------- EmailSignup
    // Rising Roots gap 5: the freebie and newsletter signups (Home, Blog).
    // Posts to /api/subscribe, which adds the visitor to Resend. A Freebie
    // signup is emailed the guide link set in Site Settings; that link is
    // deliberately NOT a block field, so it never appears in the page source
    // and cannot be swapped for another link by a visitor.
    EmailSignup: {
      label: 'Email Signup',
      fields: {
        kind: {
          type: 'radio' as const,
          label: 'Type',
          options: [
            { label: 'Newsletter', value: 'newsletter' },
            { label: 'Freebie (emails the guide set in Site Settings)', value: 'freebie' },
          ],
        },
        imageUrl: imageField('Photo (optional)'),
        eyebrow: { type: 'text', label: 'Eyebrow (optional)' },
        heading: { type: 'text', label: 'Heading' },
        body: { type: 'textarea', label: 'Text' },
        buttonText: { type: 'text', label: 'Button text' },
        successMessage: { type: 'text', label: 'Message after signing up' },
        hideUntilFilled: hideUntilFilledField,
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: {
        kind: 'newsletter',
        imageUrl: '',
        eyebrow: '',
        heading: 'Stay in the loop',
        body: 'New sessions, favorite moments and the occasional tip, straight to your inbox.',
        buttonText: 'Sign me up',
        successMessage: 'Thank you for signing up!',
        hideUntilFilled: false,
        ...styleDefaults,
        ...responsiveDefaults,
      },
      // A Freebie sign-up needs its guide link set in Site Settings, or visitors
      // would sign up and receive nothing; ask the server (a boolean only) and
      // fail closed. Same relative-in-browser, absolute-on-server pattern as the
      // other data-bound blocks.
      resolveData: async ({ props }: any) => {
        if (props.kind !== 'freebie') return { props: { resolvedFreebieReady: true } }
        try {
          const res = await fetch('/api/public-freebie-ready')
          if (!res.ok) return { props: { resolvedFreebieReady: false } }
          const data = await res.json()
          return { props: { resolvedFreebieReady: data.ready === true } }
        } catch {
          return { props: { resolvedFreebieReady: false } }
        }
      },
      render: ({ kind, imageUrl, eyebrow, heading, body, buttonText, successMessage, hideUntilFilled, resolvedFreebieReady, puck, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop }: any) => (
        <GateEmpty hide={hideUntilFilled} empty={signupIsEmpty({ kind, heading, body }, resolvedFreebieReady)} editing={puck?.isEditing} label="sign-up">
        <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
          <div className="pk-signup" style={{ display: 'grid', gridTemplateColumns: imageUrl ? 'minmax(0, 1fr) minmax(0, 1.2fr)' : '1fr', gap: 'clamp(2rem, 5vw, 5rem)', alignItems: 'center', maxWidth: imageUrl ? undefined : '40rem', margin: imageUrl ? undefined : '0 auto' }}>
            {imageUrl && (
              <PageImage loading="lazy" decoding="async" src={imageUrl} alt="" style={{ width: '100%', aspectRatio: '4 / 5', objectFit: 'cover' }} />
            )}
            <div>
              {eyebrow && <p style={eyebrowStyle}>{eyebrow}</p>}
              {heading && <h2 style={headingStyle()}>{heading}</h2>}
              {body && <p style={{ color: C.body, lineHeight: 1.8, whiteSpace: 'pre-wrap', margin: '1rem 0 1.75rem' }}>{body}</p>}
              <EmailSignupFormComponent kind={kind === 'freebie' ? 'freebie' : 'newsletter'} buttonText={buttonText || 'Sign me up'} successMessage={successMessage || 'Thank you for signing up!'} />
            </div>
          </div>
        </Section>
        </GateEmpty>
      ),
    },

    // -------------------------------------------------------- StickyPanels
    // Rising Roots "things that make my heart full" (About) and "what's
    // included" (Wedding): a photo pinned on one side while panels scroll
    // past, the photo changing to the panel in view. Each panel's photo is
    // optional; one without keeps the last photo shown.
    StickyPanels: {
      label: 'Sticky Panels',
      fields: {
        layout: {
          type: 'radio' as const,
          label: 'Layout',
          options: [
            { label: 'Photo beside text', value: 'columns' },
            { label: 'Full screen window pane', value: 'window' },
          ],
        },
        heading: { type: 'text', label: 'Section heading (optional; above the photo in the window pane)' },
        headingAfter: { type: 'text', label: 'Words under the photo (window pane only)' },
        photoSide: {
          type: 'radio' as const,
          label: 'Photo side (Photo beside text only)',
          options: [
            { label: 'Left', value: 'left' },
            { label: 'Right', value: 'right' },
          ],
        },
        panels: {
          type: 'array',
          label: 'Panels',
          arrayFields: {
            imageUrl: imageField('Photo'),
            heading: { type: 'text', label: 'Heading' },
            text: { type: 'textarea', label: 'Text' },
          },
          defaultItemProps: { imageUrl: '', heading: '', text: '' },
          getItemSummary: (item: any) => item.heading || 'New panel',
        },
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: {
        layout: 'columns',
        heading: 'A few of my favorite things',
        headingAfter: '',
        photoSide: 'left',
        panels: [
          { imageUrl: '', heading: 'Something I love', text: 'A line or two about why it matters to you.' },
          { imageUrl: '', heading: 'Where I recharge', text: 'A line or two about the place.' },
          { imageUrl: '', heading: 'Who keeps me laughing', text: 'A line or two about them.' },
        ],
        ...styleDefaults,
        ...responsiveDefaults,
      },
      render: ({ layout, heading, headingAfter, photoSide, panels, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop, puck }: any) =>
        // The window pane always pins and brings its own ground, so the
        // section style controls other than the background photo do not apply.
        layout === 'window' ? (
          <PaneWindow heading={heading} headingAfter={headingAfter} backgroundImage={backgroundImage} panels={panels ?? []} textFadeUp={textFadeUp !== false} editing={puck?.isEditing} className={visClass(hideOnMobile, hideOnDesktop)} />
        ) : (
          <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
            <StickyPanelsComponent heading={heading} panels={panels ?? []} photoSide={photoSide === 'right' ? 'right' : 'left'} />
          </Section>
        ),
    },

    // ------------------------------------------------------------ StatsRow
    // "5★ reviews / 150+ weddings / 7+ years" row from the Rising Roots
    // reference (docs/rising-roots-section-map.md). A stat with no number is
    // left out rather than shown as an empty slot.
    StatsRow: {
      label: 'Stats Row',
      fields: {
        items: {
          type: 'array',
          label: 'Stats',
          arrayFields: {
            value: { type: 'text', label: 'Number (e.g. 150+)' },
            label: { type: 'text', label: 'Label' },
          },
          defaultItemProps: { value: '', label: '' },
          getItemSummary: (item: any) => [item.value, item.label].filter(Boolean).join(' ') || 'New stat',
        },
        heading: { type: 'text', label: 'Heading above the stats (optional)' },
        buttonText: { type: 'text', label: 'Button text (optional)' },
        buttonHref: { type: 'text', label: 'Button link' },
        align: alignField,
        hideUntilFilled: hideUntilFilledField,
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: {
        items: [
          { value: '5★', label: 'Reviews on Google' },
          { value: '150+', label: 'Sessions photographed' },
          { value: '7+', label: 'Years behind the camera' },
        ],
        heading: '',
        buttonText: '',
        buttonHref: '/contact',
        align: 'center',
        hideUntilFilled: false,
        ...styleDefaults,
        ...responsiveDefaults,
      },
      render: ({ items, heading, buttonText, buttonHref, hideUntilFilled, puck, align, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop }: any) => {
        const stats = (items ?? []).filter((item: any) => item?.value?.trim())
        return (
          <GateEmpty hide={hideUntilFilled} empty={statsIsEmpty({ items })} editing={puck?.isEditing} label="stats">
          <Section stagger background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
            {heading && <h2 {...staggerItem(0, { ...headingStyle(), textAlign: align === 'center' ? 'center' : 'left', marginBottom: '2rem' })}>{heading}</h2>}
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: 'clamp(1.5rem, 5vw, 4.5rem)', justifyContent: align === 'center' ? 'center' : 'flex-start' }}>
              {stats.map((item: any, i: number) => (
                <li key={i} {...staggerItem(i + 1, { textAlign: align, minWidth: '8rem' })}>
                  <p style={headingStyle('clamp(2.25rem, 5vw, 3.5rem)')}>{item.value}</p>
                  {item.label && <p style={{ ...eyebrowStyle, margin: '0.6rem 0 0' }}>{item.label}</p>}
                </li>
              ))}
            </ul>
            {buttonText && (
              <div style={{ textAlign: align === 'center' ? 'center' : 'left' }}>
                <a href={buttonHref || '#'} {...btnProps()}>{buttonText}</a>
              </div>
            )}
          </Section>
          </GateEmpty>
        )
      },
    },

    // ------------------------------------------------------------ RichText
    RichText: {
      label: 'Text',
      fields: {
        text: { type: 'textarea', label: 'Text' },
        align: textAlignField,
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: { text: 'Tell your story here.', align: 'left', ...styleDefaults, ...responsiveDefaults },
      render: ({ text, align, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop }: any) => (
        <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
          <div style={{ maxWidth: '70ch', ...textColumnStyle(align) }}>
            <p style={{ color: C.body, fontSize: '1.05rem', lineHeight: 1.8, whiteSpace: 'pre-wrap', margin: 0 }}>{text}</p>
          </div>
        </Section>
      ),
    },

    // ----------------------------------------------------------- Statement
    // Rising Roots home: the text-only emotional intro and the pull quote.
    // A bold lead-in, a line of text and a closing line, all in the heading
    // font; "Pull quote" sets the text in the script font instead. Hidden
    // from visitors until Tynnell has written something (hide switch on by
    // default), so no placeholder wording ever reaches the public page.
    Statement: {
      label: 'Statement',
      fields: {
        lead: { type: 'text', label: 'Bold lead-in line (optional)' },
        text: { type: 'textarea', label: 'Text' },
        closing: { type: 'text', label: 'Closing line (optional)' },
        style: {
          type: 'radio' as const,
          label: 'Style',
          options: [
            { label: 'Text', value: 'text' },
            { label: 'Pull quote', value: 'quote' },
          ],
        },
        // A whole paragraph in display type is hard to read; "Reading size" sets it like body text.
        textSize: {
          type: 'radio' as const,
          label: 'Text size (Text style)',
          options: [
            { label: 'Large', value: 'large' },
            { label: 'Reading size', value: 'reading' },
          ],
        },
        align: alignField,
        hideUntilFilled: hideUntilFilledField,
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: { lead: '', text: '', closing: '', style: 'text', textSize: 'large', align: 'center', hideUntilFilled: true, ...styleDefaults, ...responsiveDefaults },
      render: ({ lead, text, closing, style, textSize, align, hideUntilFilled, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop, puck }: any) => {
        const centered = align === 'center'
        const line: React.CSSProperties = { ...headingStyle('clamp(1.75rem, 3.4vw, 3rem)'), lineHeight: 1.2, margin: '0 0 1rem', whiteSpace: 'pre-wrap' }
        const reading = style !== 'quote' && textSize === 'reading'
        const paragraph: React.CSSProperties = reading
          ? { fontFamily: BODY_FONT, color: C.body, fontSize: '1.05rem', lineHeight: 1.85, maxWidth: '34em', margin: centered ? '0 auto 1.5rem' : '0 0 1.5rem', whiteSpace: 'pre-wrap' }
          : line
        return (
          <GateEmpty hide={hideUntilFilled} empty={statementIsEmpty({ lead, text, closing })} editing={puck?.isEditing} label="statement">
            <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
              <div style={{ maxWidth: '40em', margin: centered ? '0 auto' : undefined, textAlign: centered ? 'center' : 'left' }}>
                {lead && <p style={line}><strong style={{ fontWeight: 600 }}>{lead}</strong></p>}
                {text && (style === 'quote'
                  ? <blockquote style={{ ...line, margin: '0 0 1rem', fontFamily: 'var(--font-script-role, var(--font-heading))', fontSize: 'clamp(2rem, 4.4vw, 3.5rem)' }}>{text}</blockquote>
                  : <p style={paragraph}>{text}</p>)}
                {closing && <p style={reading ? { ...line, fontStyle: 'italic', fontSize: 'clamp(1.35rem, 2.2vw, 1.85rem)' } : line}>{closing}</p>}
              </div>
            </Section>
          </GateEmpty>
        )
      },
    },

    // ------------------------------------------------------ TypewriterHeading
    TypewriterHeading: {
      label: 'Typewriter Text',
      fields: {
        prefix: { type: 'text', label: 'Prefix (optional, stays static)' },
        phrases: {
          type: 'array',
          label: 'Phrases (typed one at a time, in a loop)',
          arrayFields: { text: { type: 'text', label: 'Phrase' } },
          defaultItemProps: { text: 'A new phrase' },
          getItemSummary: (item: any) => item?.text || 'Phrase',
        },
        size: {
          type: 'select',
          label: 'Size',
          options: [
            { label: 'Small', value: 'clamp(1.1rem, 2.5vw, 1.5rem)' },
            { label: 'Medium', value: 'clamp(1.6rem, 3.5vw, 2.75rem)' },
            { label: 'Large', value: 'clamp(2rem, 5vw, 3.75rem)' },
          ],
        },
        align: alignField,
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: {
        prefix: 'I photograph ',
        phrases: [
          { text: 'weddings.' },
          { text: 'portraits.' },
          { text: 'families.' },
        ],
        size: 'clamp(1.6rem, 3.5vw, 2.75rem)',
        align: 'center',
        ...styleDefaults,
        ...responsiveDefaults,
      },
      render: ({ prefix, phrases, size, align, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop }: any) => (
        <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
          <p style={{ ...headingStyle(size), textAlign: align, maxWidth: align === 'center' ? '70ch' : undefined, margin: align === 'center' ? '0 auto' : 0 }}>
            {prefix}
            <TypewriterText phrases={(phrases ?? []).map((p: any) => p.text).filter(Boolean)} />
          </p>
        </Section>
      ),
    },

    // ------------------------------------------------------- SplitImageText
    SplitImageText: {
      label: 'Split Image + Text',
      fields: {
        // TYN-329: same content fields power all 3 layouts. imagePosition
        // only applies to Side by side; Image overlay/Stacked always use a
        // fixed arrangement since a 2-way position toggle isn't meaningful
        // for a single full-width image.
        layout: layoutField(SPLIT_LAYOUT_OPTIONS),
        imageUrl: imageField('Image'),
        // More photos that take turns with the main one on their own timer, with
        // a soft fade (as on Rising Roots). Leave empty for a single still photo.
        // Replaces "Scroll fade-in" for the photo.
        extraPhotos: {
          type: 'array',
          label: 'Extra photos, change by themselves (Side by side, Image overlay and Framed photo)',
          arrayFields: { imageUrl: imageField('Photo') },
          defaultItemProps: { imageUrl: '' },
          getItemSummary: (item: any, i?: number) => (item?.imageUrl ? `Photo ${(i ?? 0) + 2}` : 'Empty photo'),
        },
        photoSeconds: { type: 'number', label: 'Seconds per photo (with extra photos)', min: 2, max: 30 },
        backgroundImage: imageField('Faint background photo (Framed photo only)'),
        imagePosition: {
          type: 'radio',
          label: 'Image position (Side by side and Framed photo)',
          options: [
            { label: 'Left', value: 'left' },
            { label: 'Right', value: 'right' },
          ],
        },
        eyebrow: { type: 'text', label: 'Eyebrow (optional)' },
        heading: { type: 'text', label: 'Heading' },
        body: { type: 'textarea', label: 'Body text' },
        buttonText: { type: 'text', label: 'Button text (optional)' },
        buttonHref: { type: 'text', label: 'Button link' },
        // Editorial controls: let the image run off the canvas edge and sit
        // off the section's own baseline, which is what stops alternating
        // rows reading as a stack of equal boxes.
        imageBleed: {
          type: 'select',
          label: 'Image bleed off edge (Side by side only)',
          options: [
            { label: 'None', value: 'none' },
            { label: 'Small', value: 'small' },
            { label: 'Medium', value: 'medium' },
            { label: 'Large', value: 'large' },
          ],
        },
        imageOffset: {
          type: 'select',
          label: 'Image vertical offset (Side by side only)',
          options: [
            { label: 'None', value: 'none' },
            { label: 'Raised', value: 'up' },
            { label: 'Lowered', value: 'down' },
          ],
        },
        background: bgField,
        scrollFadeIn: scrollFadeInField,
        scrollOverlap: scrollOverlapField,
        photoMovement: photoMovementField,
        hideUntilFilled: hideUntilFilledField,
        ...responsiveFields,
      },
      defaultProps: {
        layout: 'side-by-side',
        imageUrl: '',
        extraPhotos: [],
        photoSeconds: 3.5,
        backgroundImage: '',
        imagePosition: 'left',
        eyebrow: '',
        heading: 'Where It All Began',
        body: 'Share the story behind your work. A sentence or two that gives visitors a sense of who you are.',
        buttonText: '',
        buttonHref: '',
        imageBleed: 'none',
        imageOffset: 'none',
        background: 'transparent',
        scrollFadeIn: false,
        scrollOverlap: false,
        photoMovement: 'gentle',
        hideUntilFilled: false,
        ...responsiveDefaults,
      },
      render: (props: any) => (
        <GateEmpty hide={props.hideUntilFilled} empty={splitIsEmpty(props)} editing={props.puck?.isEditing} label="story section">
          {renderSplitImageText(props)}
        </GateEmpty>
      ),
    },

    // -------------------------------------------------------------- Services
    Services: {
      label: 'Services / Pricing',
      fields: {
        heading: { type: 'text', label: 'Heading (optional)' },
        items: {
          type: 'array',
          label: 'Cards',
          arrayFields: {
            name: { type: 'text', label: 'Name' },
            price: { type: 'text', label: 'Price' },
            description: { type: 'textarea', label: 'Description' },
          },
          defaultItemProps: { name: 'Session', price: '$350', description: 'What this session includes.' },
          getItemSummary: (item: any) => item?.name || 'Card',
        },
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: {
        heading: 'Services',
        items: [
          { name: 'Portrait Session', price: '$350', description: 'A 1-hour session at the location of your choice.' },
          { name: 'Wedding Collection', price: 'From $2,800', description: 'Full-day coverage with a second shooter.' },
        ],
        ...styleDefaults,
        ...responsiveDefaults,
      },
      render: ({ heading, items, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop }: any) => (
        <Section stagger background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
          {heading && <h2 {...staggerItem(0, { ...headingStyle(), textAlign: 'center', marginBottom: '2.5rem' })}>{heading}</h2>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem', maxWidth: '1100px', margin: '0 auto' }}>
            {(items ?? []).map((it: any, i: number) => (
              <div key={i} {...staggerItem(i + 1, { background: C.accent, border: `1px solid ${C.border}`, borderRadius: '4px', padding: '1.75rem' })}>
                <h3 style={{ fontFamily: HEADING_FONT, color: C.heading, fontSize: '1.15rem', margin: 0 }}>{it.name}</h3>
                {it.price && <p style={{ color: C.detail, fontSize: '1.4rem', fontFamily: HEADING_FONT, margin: '0.5rem 0 0.85rem' }}>{it.price}</p>}
                {it.description && <p style={{ color: C.body, lineHeight: 1.7, fontSize: '0.9rem', margin: 0 }}>{it.description}</p>}
              </div>
            ))}
          </div>
        </Section>
      ),
    },

    // ------------------------------------------------------- SpecialtiesReveal
    // TYN-345: click (or hover) a session-type item to crossfade a photo panel
    // to match it. Puck-block equivalent of the same interaction shipped on
    // the hardcoded About page (app/(site)/about/SpecialtyReveal.tsx) - needed
    // separately since About is currently promoted to a Puck page, so the
    // hardcoded branch's version never renders on the live site.
    SpecialtiesReveal: {
      label: 'Session Types (click to reveal photo)',
      fields: {
        items: {
          type: 'array',
          label: 'Session Types',
          arrayFields: {
            heading: { type: 'text', label: 'Name' },
            body: { type: 'textarea', label: 'Description (optional)' },
            photo: imageField('Photo (optional)'),
          },
          defaultItemProps: { heading: 'Weddings', body: '', photo: '' },
          getItemSummary: (item: any) => item?.heading || 'Session type',
        },
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: {
        items: [
          { heading: 'Weddings', body: '', photo: '' },
          { heading: 'Engagements', body: '', photo: '' },
          { heading: 'Portraits', body: '', photo: '' },
          { heading: 'Family Sessions', body: '', photo: '' },
          { heading: 'Maternity', body: '', photo: '' },
          { heading: 'Events', body: '', photo: '' },
        ],
        ...styleDefaults,
        ...responsiveDefaults,
      },
      render: ({ items, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop }: any) => (
        <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
          <SpecialtiesRevealBlock items={items ?? []} bodyColor={C.body} detailColor={C.detail} bodyFont={BODY_FONT} />
        </Section>
      ),
    },

    // ------------------------------------------------------- LiveServices
    // TYN-341 phase 4: live-bound to the real services collection, unlike
    // Services above (a manually-picked, static list baked into the page
    // content). This is what lets /services be promoted to the block editor
    // without losing the real, always-current pricing - matching Pixieset's
    // reference where every page is an ordinary editable canvas with live
    // data inside, not a locked preview. Same resolveData pattern as
    // PortfolioGrid/AlbumGrid above: fetches /api/public-services rather
    // than Payload's own /api/services (requires auth), and reuses the
    // exact card component (ServicesGridComponent) the real /services page
    // now also uses, so there is one markup implementation, not two.
    LiveServices: {
      label: 'Services (Live)',
      fields: {
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: { ...styleDefaults, ...responsiveDefaults },
      resolveData: async () => {
        try {
          const res = await fetch('/api/public-services')
          if (!res.ok) return { props: { resolvedServices: [] } }
          const data = await res.json()
          return { props: { resolvedServices: data.services ?? [] } }
        } catch {
          return { props: { resolvedServices: [] } }
        }
      },
      render: ({ resolvedServices, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop }: any) => (
        <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
          <ServicesGridComponent services={resolvedServices ?? []} />
        </Section>
      ),
    },

    // ----------------------------------------------------------- Testimonials
    Testimonials: {
      label: 'Testimonials',
      fields: {
        heading: { type: 'text', label: 'Heading (optional)' },
        items: {
          type: 'array',
          label: 'Quotes',
          arrayFields: {
            quote: { type: 'textarea', label: 'Quote' },
            name: { type: 'text', label: 'Client name' },
          },
          defaultItemProps: { quote: 'Tynnell captured our day perfectly.', name: 'A Happy Client' },
          getItemSummary: (item: any) => item?.name || 'Quote',
        },
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: {
        heading: 'Kind Words',
        items: [
          { quote: 'Working with Tynnell was effortless. The photos feel like us.', name: 'Sarah & James' },
        ],
        background: 'var(--color-bg-accent, #131313)',
        spacing: 'normal',
        ...responsiveDefaults,
      },
      render: ({ heading, items, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop }: any) => (
        <Section stagger background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
          {heading && <h2 {...staggerItem(0, { ...headingStyle(), textAlign: 'center', marginBottom: '2.5rem' })}>{heading}</h2>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem', maxWidth: '1100px', margin: '0 auto' }}>
            {(items ?? []).map((it: any, i: number) => (
              <figure key={i} {...staggerItem(i + 1, { margin: 0, padding: '1.75rem', border: `1px solid ${C.border}`, borderRadius: '4px' })}>
                <blockquote style={{ margin: 0, color: C.body, fontStyle: 'italic', lineHeight: 1.7 }}>&ldquo;{it.quote}&rdquo;</blockquote>
                {it.name && <figcaption style={{ marginTop: '1rem', color: C.detail, fontSize: '0.8rem', letterSpacing: '0.06em' }}><span aria-hidden="true">- </span>{it.name}</figcaption>}
              </figure>
            ))}
          </div>
        </Section>
      ),
    },

    // ------------------------------------------------------- LiveTestimonials
    // TYN-341 phase 4: live-bound to the real testimonials collection
    // (ALL of them, sorted by displayOrder - matching /testimonials, not the
    // homepage's "featured" subset), unlike Testimonials above (a manually-
    // picked, static list). Same resolveData pattern as LiveServices above,
    // fetching /api/public-testimonials and reusing the exact list
    // component (TestimonialsListComponent) the real /testimonials page now
    // also uses.
    LiveTestimonials: {
      label: 'Testimonials (Live)',
      fields: {
        // TYN-354: reference site pairs a sticky photo panel with the quote
        // list, swapping photos as different testimonials scroll into view.
        // Opt-in (TYN-338 style-exposure convention) - default keeps the
        // original per-item layout already shipped on /testimonials.
        stickyPhotoScroll: {
          type: 'radio' as const,
          label: 'Layout',
          options: [
            { label: 'Photo beside each quote', value: false },
            { label: 'Sticky photo, changes on scroll', value: true },
            { label: 'Slider with numbers (two or more quotes)', value: 'slider' },
            { label: 'Pinned photo, large quotes (Rising Roots)', value: 'pinned' },
            { label: 'Full screen window pane', value: 'window' },
          ],
        },
        // Used by the pinned and window pane layouts; clear either to leave it out.
        kindWordsLabel: { type: 'text' as const, label: 'Small label above (pinned and window pane)' },
        photoCaption: { type: 'text' as const, label: 'Caption under the photo (pinned and window pane)' },
        hideUntilFilled: hideUntilFilledField,
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: { stickyPhotoScroll: false, kindWordsLabel: 'Kind words', photoCaption: 'From kinder people', hideUntilFilled: false, ...styleDefaults, ...responsiveDefaults },
      resolveData: async () => {
        try {
          const res = await fetch('/api/public-testimonials')
          if (!res.ok) return { props: { resolvedTestimonials: [] } }
          const data = await res.json()
          return { props: { resolvedTestimonials: data.testimonials ?? [] } }
        } catch {
          return { props: { resolvedTestimonials: [] } }
        }
      },
      render: ({ resolvedTestimonials, stickyPhotoScroll, kindWordsLabel, photoCaption, hideUntilFilled, puck, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop }: any) => (
        <GateEmpty hide={hideUntilFilled} empty={testimonialsIsEmpty(resolvedTestimonials)} editing={puck?.isEditing} label="testimonials">
          {stickyPhotoScroll === 'window' && !testimonialsIsEmpty(resolvedTestimonials) ? (
            // The pane's stage and quotes are page sections of their own, not inside a Section.
            <PaneWindow
              quotes
              heading={kindWordsLabel}
              headingAfter={photoCaption}
              backgroundImage={backgroundImage}
              panels={resolvedTestimonials.map((t: any) => ({ imageUrl: t.photoUrl ?? '', heading: t.clientName, text: t.quote }))}
              textFadeUp={textFadeUp !== false}
              editing={puck?.isEditing}
              className={visClass(hideOnMobile, hideOnDesktop)}
            />
          ) : (
            <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
              <TestimonialsListComponent testimonials={resolvedTestimonials ?? []} stickyPhotoScroll={stickyPhotoScroll} label={kindWordsLabel} caption={photoCaption} onPhoto={Boolean(backgroundImage)} />
            </Section>
          )}
        </GateEmpty>
      ),
    },

    // ----------------------------------------------------------- Accordion
    Accordion: {
      label: 'Accordion',
      fields: {
        heading: { type: 'text', label: 'Heading (optional)' },
        layout: {
          type: 'radio',
          label: 'Show as',
          options: [
            { label: 'Folding questions', value: 'folding' },
            { label: 'Quiz, all answers showing', value: 'quiz' },
          ],
        },
        items: {
          type: 'array',
          label: 'Sections',
          arrayFields: {
            title: { type: 'text', label: 'Title' },
            body: { type: 'textarea', label: 'Body (for a quiz: one choice per line)' },
            pick: { type: 'number', label: 'Quiz only: circle which line (1 is the first)' },
          },
          defaultItemProps: { title: 'A common question', body: 'The answer, in a sentence or two.' },
          getItemSummary: (item: any) => item?.title || 'Section',
        },
        hideUntilFilled: hideUntilFilledField,
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: {
        heading: 'Frequently Asked Questions',
        layout: 'folding',
        items: [
          { title: 'How far in advance should I book?', body: 'Most sessions book 4-8 weeks out - weddings often further ahead.' },
        ],
        hideUntilFilled: false,
        ...styleDefaults,
        ...responsiveDefaults,
      },
      render: ({ heading, layout, items, hideUntilFilled, puck, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop }: any) => (
        <GateEmpty hide={hideUntilFilled} empty={faqIsEmpty({ items })} editing={puck?.isEditing} label="questions">
        <Section stagger background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
          {heading && <h2 {...staggerItem(0, { ...headingStyle(), textAlign: 'center', marginBottom: '2rem' })}>{heading}</h2>}
          {layout === 'quiz' ? <QuizBlock items={items ?? []} /> : <AccordionBlock items={items ?? []} />}
        </Section>
        </GateEmpty>
      ),
    },
    // ------------------------------------------------------- ContactFormBlock
    // TYN-341 phase 5: resolveData fetches the same min/max session-date
    // bounds the real /contact page computes from BookingSettings (via
    // /api/public-booking-dates), rather than the bare, unbounded date input
    // this block previously rendered - the gap the page-promotion plan
    // flagged before /contact could be safely promoted.
    ContactFormBlock: {
      label: 'Contact Form',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow (optional)' },
        heading: { type: 'text', label: 'Heading (optional)' },
        subtext: { type: 'textarea', label: 'Subtext (optional)' },
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: {
        eyebrow: '',
        heading: "Let's Connect",
        subtext: "Fill out the form and I'll be in touch within 48 hours.",
        ...styleDefaults,
        ...responsiveDefaults,
      },
      resolveData: resolveBookingDates,
      render: ({ eyebrow, heading, subtext, resolvedMinDate, resolvedMaxDate, resolvedAwayNotice, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop }: any) => (
        <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
          <div style={{ maxWidth: '640px', margin: '0 auto' }}>
            {eyebrow && <p style={{ ...eyebrowStyle, textAlign: 'center' }}>{eyebrow}</p>}
            {heading && <h2 style={{ ...headingStyle(), textAlign: 'center' }}>{heading}</h2>}
            {subtext && <p style={{ marginTop: '0.85rem', marginBottom: '2rem', color: C.detail, textAlign: 'center' }}>{subtext}</p>}
            <AwayNotice text={resolvedAwayNotice} />
            <ContactForm minDate={resolvedMinDate} maxDate={resolvedMaxDate} />
          </div>
        </Section>
      ),
    },
    // ----------------------------------------------------------------- CTA
    CTA: {
      label: 'Call to Action',
      fields: {
        eyebrow: { type: 'text', label: 'Small label above the heading (optional)' },
        heading: { type: 'text', label: 'Heading' },
        subtext: { type: 'textarea', label: 'Subtext (optional)' },
        buttonText: { type: 'text', label: 'Button text' },
        buttonHref: { type: 'text', label: 'Button link' },
        align: alignField,
        hideUntilFilled: hideUntilFilledField,
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: {
        eyebrow: '',
        align: 'center',
        heading: 'Ready to create something beautiful?',
        subtext: '',
        buttonText: 'Book a Session',
        buttonHref: '/contact',
        background: 'transparent',
        spacing: 'spacious',
        hideUntilFilled: false,
        ...responsiveDefaults,
      },
      render: ({ eyebrow, align, heading, subtext, buttonText, buttonHref, hideUntilFilled, puck, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop }: any) => (
        <GateEmpty hide={hideUntilFilled} empty={ctaIsEmpty({ heading })} editing={puck?.isEditing} label="call to action">
        <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
          {/* Pages saved before the alignment field existed have no value: they stay centred. */}
          <div style={align === 'left' ? { textAlign: 'left', maxWidth: '1000px', margin: '0 auto' } : { textAlign: 'center' }}>
            {eyebrow && <p style={{ ...eyebrowStyle, color: C.detail }}>{eyebrow}</p>}
            {heading?.trim() && <h2 style={align === 'left' ? { ...headingStyle(), maxWidth: '18ch' } : headingStyle()}>{heading}</h2>}
            {subtext && <p style={{ color: C.detail, maxWidth: '60ch', margin: align === 'left' ? '0.85rem 0 0' : '0.85rem auto 0' }}>{subtext}</p>}
            {buttonText && <a href={buttonHref || '#'} {...btnProps()}>{buttonText}</a>}
          </div>
        </Section>
        </GateEmpty>
      ),
    },

    // ---------------------------------------------------------- PathChoice
    // Rising Roots home "What brings you here today?": a heading and up to four
    // photo cards, each linking to a page. A card needs a label AND a link to
    // count; with none complete the block is hidden from visitors.
    PathChoice: {
      label: 'Choice Cards',
      fields: {
        heading: { type: 'text', label: 'Heading (optional)' },
        cards: {
          type: 'array',
          label: 'Cards',
          max: 4,
          arrayFields: {
            imageUrl: imageField('Photo'),
            label: { type: 'text', label: 'Label' },
            href: { type: 'text', label: 'Link (a page like /book)' },
          },
          defaultItemProps: { imageUrl: '', label: '', href: '' },
          getItemSummary: (item: any) => item?.label || 'New card',
        },
        hideUntilFilled: hideUntilFilledField,
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: {
        heading: '',
        cards: [{ imageUrl: '', label: '', href: '' }, { imageUrl: '', label: '', href: '' }],
        hideUntilFilled: true,
        ...styleDefaults,
        ...responsiveDefaults,
      },
      render: ({ heading, cards, hideUntilFilled, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop, puck }: any) => {
        const complete = (cards ?? []).filter((c: any) => c?.label?.trim() && c?.href?.trim())
        // With no photo at all, blank frames look unfinished, so visitors get the links alone. The
        // editor keeps the frames to show where photos go.
        const framed = Boolean(puck?.isEditing) || complete.some((c: any) => c.imageUrl)
        const layout: React.CSSProperties = framed
          ? { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 'clamp(1rem, 3vw, 2.5rem)' }
          : { display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 'clamp(1.5rem, 5vw, 4rem)' }
        return (
          <GateEmpty hide={hideUntilFilled} empty={pathChoiceIsEmpty({ cards })} editing={puck?.isEditing} label="choice cards">
            <Section stagger background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
              {heading && <h2 {...staggerItem(0, { ...headingStyle(), textAlign: 'center', marginBottom: '2.5rem' })}>{heading}</h2>}
              <div style={{ ...layout, maxWidth: '1000px', margin: '0 auto' }}>
                {complete.map((c: any, i: number) => (
                  <a key={i} href={c.href} {...staggerItem(i + 1, { display: 'block', textDecoration: 'none', color: 'inherit' })}>
                    {framed && (
                      <div style={{ aspectRatio: '4 / 5', overflow: 'hidden', background: C.accent }}>
                        {c.imageUrl && (
                          <PageImage loading="lazy" decoding="async" src={c.imageUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                        )}
                      </div>
                    )}
                    <p style={{ ...headingStyle('clamp(1.25rem, 2.2vw, 1.75rem)'), marginTop: framed ? '1rem' : 0 }}>
                      {c.label} <span aria-hidden="true">→</span>
                    </p>
                  </a>
                ))}
              </div>
            </Section>
          </GateEmpty>
        )
      },
    },

    // ------------------------------------------------------------ Packages
    // Rising Roots "Collections": up to three priced cards. Prices and what is
    // included are Tynnell's own words, never computed. A card needs a name AND
    // a price line to show; with none complete the block is hidden from visitors.
    Packages: {
      label: 'Packages',
      fields: {
        heading: { type: 'text', label: 'Heading (optional)' },
        cards: {
          type: 'array',
          label: 'Packages',
          max: 3,
          arrayFields: {
            name: { type: 'text', label: 'Name' },
            price: { type: 'text', label: 'Price line (for example "From $4,000")' },
            description: { type: 'textarea', label: 'Short description' },
            features: { type: 'textarea', label: 'What is included (one per line)' },
            buttonText: { type: 'text', label: 'Button text (optional)' },
            buttonHref: { type: 'text', label: 'Button link (optional)' },
          },
          defaultItemProps: { name: '', price: '', description: '', features: '', buttonText: '', buttonHref: '' },
          getItemSummary: (item: any) => item?.name || 'New package',
        },
        hideUntilFilled: hideUntilFilledField,
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: {
        heading: '',
        cards: [
          { name: '', price: '', description: '', features: '', buttonText: '', buttonHref: '' },
          { name: '', price: '', description: '', features: '', buttonText: '', buttonHref: '' },
          { name: '', price: '', description: '', features: '', buttonText: '', buttonHref: '' },
        ],
        hideUntilFilled: true,
        ...styleDefaults,
        ...responsiveDefaults,
      },
      render: ({ heading, cards, hideUntilFilled, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop, puck }: any) => {
        const complete = (cards ?? []).filter((c: any) => c?.name?.trim() && c?.price?.trim())
        return (
          <GateEmpty hide={hideUntilFilled} empty={packagesIsEmpty({ cards })} editing={puck?.isEditing} label="packages">
            <Section stagger background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
              {heading && <h2 {...staggerItem(0, { ...headingStyle(), textAlign: 'center', marginBottom: '2.5rem' })}>{heading}</h2>}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 'clamp(1rem, 3vw, 2rem)', maxWidth: '1100px', margin: '0 auto' }}>
                {complete.map((c: any, i: number) => {
                  const features = linesOf(c.features)
                  return (
                    <div key={i} {...staggerItem(i + 1, { display: 'flex', flexDirection: 'column', padding: 'clamp(1.5rem, 3vw, 2.25rem)', border: `1px solid ${C.border}`, background: C.accent })}>
                      <h3 style={headingStyle('clamp(1.35rem, 2.4vw, 1.9rem)')}>{c.name}</h3>
                      <p style={{ margin: '0.5rem 0 0', color: C.detail, fontFamily: BODY_FONT, letterSpacing: '0.04em' }}>{c.price}</p>
                      {c.description?.trim() && <p style={{ margin: '1rem 0 0', color: C.body, whiteSpace: 'pre-wrap' }}>{c.description}</p>}
                      {features.length > 0 && (
                        <ul style={{ margin: '1rem 0 0', paddingLeft: '1.1rem', color: C.body }}>
                          {features.map((f, j) => <li key={j} style={{ marginBottom: '0.35rem' }}>{f}</li>)}
                        </ul>
                      )}
                      {c.buttonText?.trim() && c.buttonHref?.trim() && (
                        <a href={c.buttonHref} {...btnProps({ alignSelf: 'flex-start' })}>{c.buttonText}</a>
                      )}
                    </div>
                  )
                })}
              </div>
            </Section>
          </GateEmpty>
        )
      },
    },

    // --------------------------------------------------------------- Steps
    // Rising Roots "How booking works": numbered steps. Numbers come from the
    // position of each filled step (01, 02, ...), never typed, so reordering or
    // removing a step renumbers the rest. A step needs a title to show.
    Steps: {
      label: 'Booking Steps',
      fields: {
        heading: { type: 'text', label: 'Heading (optional)' },
        steps: {
          type: 'array',
          label: 'Steps',
          max: 6,
          arrayFields: {
            title: { type: 'text', label: 'Title' },
            body: { type: 'textarea', label: 'A sentence or two' },
          },
          defaultItemProps: { title: '', body: '' },
          getItemSummary: (item: any) => item?.title || 'New step',
        },
        hideUntilFilled: hideUntilFilledField,
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: {
        heading: '',
        steps: [
          { title: '', body: '' },
          { title: '', body: '' },
          { title: '', body: '' },
          { title: '', body: '' },
          { title: '', body: '' },
        ],
        hideUntilFilled: true,
        ...styleDefaults,
        ...responsiveDefaults,
      },
      render: ({ heading, steps, hideUntilFilled, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop, puck }: any) => {
        const filled = (steps ?? []).filter((s: any) => s?.title?.trim())
        return (
          <GateEmpty hide={hideUntilFilled} empty={stepsIsEmpty({ steps })} editing={puck?.isEditing} label="booking steps">
            <Section stagger background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
              {heading && <h2 {...staggerItem(0, { ...headingStyle(), textAlign: 'center', marginBottom: '2.5rem' })}>{heading}</h2>}
              <ol style={{ listStyle: 'none', margin: '0 auto', padding: 0, maxWidth: '760px', display: 'grid', gap: 'clamp(1.25rem, 3vw, 2rem)' }}>
                {filled.map((s: any, i: number) => (
                  <li key={i} {...staggerItem(i + 1, { display: 'flex', gap: 'clamp(1rem, 3vw, 2rem)', alignItems: 'baseline' })}>
                    <span data-step-number="" style={{ ...headingStyle('clamp(1.75rem, 3.5vw, 2.5rem)'), color: C.detail, minWidth: '3rem' }}>
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <div>
                      <h3 style={headingStyle('clamp(1.2rem, 2.2vw, 1.6rem)')}>{s.title}</h3>
                      {s.body?.trim() && <p style={{ margin: '0.5rem 0 0', color: C.body, whiteSpace: 'pre-wrap' }}>{s.body}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            </Section>
          </GateEmpty>
        )
      },
    },

    // ------------------------------------------------------ FeatureColumns
    // Rising Roots "What's included" and benefits lists: up to four titled
    // columns of short lines. One filled column renders as a single list. A
    // column needs a title and at least one line to show.
    FeatureColumns: {
      label: 'Columns List',
      fields: {
        heading: { type: 'text', label: 'Heading (optional)' },
        columns: {
          type: 'array',
          label: 'Columns',
          max: 4,
          arrayFields: {
            title: { type: 'text', label: 'Column title' },
            lines: { type: 'textarea', label: 'Lines (one per line)' },
          },
          defaultItemProps: { title: '', lines: '' },
          getItemSummary: (item: any) => item?.title || 'New column',
        },
        hideUntilFilled: hideUntilFilledField,
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: {
        heading: '',
        columns: [
          { title: '', lines: '' },
          { title: '', lines: '' },
          { title: '', lines: '' },
        ],
        hideUntilFilled: true,
        ...styleDefaults,
        ...responsiveDefaults,
      },
      render: ({ heading, columns, hideUntilFilled, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop, puck }: any) => {
        const filled = (columns ?? []).filter((c: any) => c?.title?.trim() && linesOf(c.lines).length > 0)
        return (
          <GateEmpty hide={hideUntilFilled} empty={columnsIsEmpty({ columns })} editing={puck?.isEditing} label="columns">
            <Section stagger background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
              {heading && <h2 {...staggerItem(0, { ...headingStyle(), textAlign: 'center', marginBottom: '2.5rem' })}>{heading}</h2>}
              <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(${filled.length === 1 ? '280px' : '220px'}, 1fr))`, gap: 'clamp(1.5rem, 3vw, 2.5rem)', maxWidth: filled.length === 1 ? '640px' : '1100px', margin: '0 auto' }}>
                {filled.map((c: any, i: number) => (
                  <div key={i} {...staggerItem(i + 1)}>
                    <h3 style={headingStyle('clamp(1.2rem, 2.2vw, 1.6rem)')}>{c.title}</h3>
                    <ul style={{ margin: '0.85rem 0 0', paddingLeft: '1.1rem', color: C.body }}>
                      {linesOf(c.lines).map((l, j) => <li key={j} style={{ marginBottom: '0.4rem' }}>{l}</li>)}
                    </ul>
                  </div>
                ))}
              </div>
            </Section>
          </GateEmpty>
        )
      },
    },

    // -------------------------------------------------------- InquiryForm
    // The shorter wedding / portrait inquiry forms from Rising Roots. Posts to
    // /api/contact with a `kind`. Not gated: a form is useful with no words.
    InquiryForm: {
      label: 'Inquiry Form',
      fields: {
        kind: {
          type: 'radio',
          label: 'Which form',
          options: [
            { label: 'Wedding', value: 'wedding' },
            { label: 'Portrait', value: 'portrait' },
            { label: 'Visitor chooses', value: 'choice' },
          ],
        },
        eyebrow: { type: 'text', label: 'Eyebrow (optional)' },
        heading: { type: 'text', label: 'Heading (optional)' },
        subtext: { type: 'textarea', label: 'Subtext (optional)' },
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: {
        kind: 'wedding',
        eyebrow: '',
        heading: '',
        subtext: '',
        ...styleDefaults,
        ...responsiveDefaults,
      },
      resolveData: resolveBookingDates,
      render: ({ kind, eyebrow, heading, subtext, resolvedMinDate, resolvedMaxDate, resolvedAwayNotice, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop }: any) => (
        <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
          <div id="inquire" style={{ maxWidth: '640px', margin: '0 auto' }}>
            {eyebrow && <p style={{ ...eyebrowStyle, textAlign: 'center' }}>{eyebrow}</p>}
            {heading && <h2 style={{ ...headingStyle(), textAlign: 'center' }}>{heading}</h2>}
            {subtext && <p style={{ marginTop: '0.85rem', marginBottom: '2rem', color: C.detail, textAlign: 'center' }}>{subtext}</p>}
            <AwayNotice text={resolvedAwayNotice} />
            <InquiryFormComponent kind={kind ?? 'wedding'} minDate={resolvedMinDate} maxDate={resolvedMaxDate} />
          </div>
        </Section>
      ),
    },

    // -------------------------------------------------------- PhotoGallery
    PhotoGallery: {
      label: 'Photo Gallery',
      fields: {
        // TYN-329: photos/size/aspect/frame apply across all 3 layouts (aspect
        // is ignored by Masonry, which preserves each photo's natural ratio).
        layout: layoutField(GALLERY_LAYOUT_OPTIONS),
        images: {
          type: 'array',
          label: 'Photos',
          arrayFields: { url: imageField('Image') },
          defaultItemProps: { url: '' },
          getItemSummary: (item: any) => item?.url || 'Photo',
        },
        size: {
          type: 'select',
          label: 'Tile size',
          options: [
            { label: 'Large (2-3 across)', value: '440px' },
            { label: 'Medium (3-4 across)', value: '300px' },
            { label: 'Small (4-5 across)', value: '220px' },
          ],
        },
        aspect: {
          type: 'select',
          label: 'Shape (Grid/Featured only)',
          options: [
            { label: 'Portrait', value: '4 / 5' },
            { label: 'Square', value: '1 / 1' },
            { label: 'Landscape', value: '3 / 2' },
          ],
        },
        frame: {
          type: 'radio',
          label: 'Photo style',
          options: [
            { label: 'Clean', value: 'plain' },
            { label: 'Taped', value: 'taped' },
            { label: 'Polaroid', value: 'polaroid' },
          ],
        },
        ...responsiveFields,
      },
      defaultProps: { layout: 'grid', images: [], size: '300px', aspect: '4 / 5', frame: 'plain', ...responsiveDefaults },
      render: ({ layout, images, size, aspect, frame, hideOnMobile, hideOnDesktop, puck }: any) => {
        const valid = (images ?? []).filter((i: any) => i?.url)
        const taped = frame === 'taped'
        const polaroid = frame === 'polaroid'
        const framed = taped || polaroid
        const frameClass = taped ? 'pk-taped' : polaroid ? 'pk-polaroid' : undefined
        const cols = GALLERY_COLS_BY_SIZE[size] ?? 3
        const gap = framed ? 'clamp(1.5rem,3vw,2.75rem)' : '0.75rem'

        if (valid.length === 0) {
          if (!puck?.isEditing) return <></>
          return (
            <section className={visClass(hideOnMobile, hideOnDesktop)} style={{ padding: 'clamp(1.5rem,4vw,3rem) clamp(1.25rem,2.5vw,2.5rem)' }}>
              <p style={{ color: C.detail, textAlign: 'center' }}>Add photos to populate the gallery.</p>
            </section>
          )
        }

        if (layout === 'masonry') {
          return (
            <section className={visClass(hideOnMobile, hideOnDesktop)} style={{ padding: framed ? 'clamp(2rem,5vw,3.75rem) clamp(1.25rem,3vw,3rem)' : 'clamp(1.5rem,4vw,3rem) clamp(1.25rem,2.5vw,2.5rem)' }}>
              <div className="pk-cols-flow" style={{ columnCount: cols, columnGap: gap }}>
                {valid.map((img: any, i: number) => (
                  <div key={i} className={frameClass} style={{ breakInside: 'avoid', marginBottom: gap, transform: framed ? `rotate(${(i % 2 === 0 ? -1 : 1) * (1.2 + (i % 3) * 0.6)}deg)` : undefined }}>
                    <PageImage src={img.url} alt="" style={{ width: '100%', height: 'auto', display: 'block', borderRadius: framed ? undefined : '2px' }} />
                  </div>
                ))}
              </div>
            </section>
          )
        }

        if (layout === 'featured') {
          return (
            <section className={visClass(hideOnMobile, hideOnDesktop)} style={{ padding: framed ? 'clamp(2rem,5vw,3.75rem) clamp(1.25rem,3vw,3rem)' : 'clamp(1.5rem,4vw,3rem) clamp(1.25rem,2.5vw,2.5rem)' }}>
              <div className="pk-cols-grid" style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gridAutoRows: '1fr', gap, alignItems: 'start' }}>
                {valid.map((img: any, i: number) => {
                  const isFeatured = i === 0 && valid.length > 1
                  const tile = (
                    <PageImage src={img.url} alt="" style={{ width: '100%', height: '100%', aspectRatio: isFeatured ? undefined : aspect, objectFit: 'cover', borderRadius: framed ? undefined : '2px' }} />
                  )
                  return (
                    <div
                      key={i}
                      className={frameClass}
                      style={{
                        gridColumn: isFeatured ? `span ${Math.min(2, cols)}` : undefined,
                        gridRow: isFeatured ? 'span 2' : undefined,
                        transform: framed ? `rotate(${(i % 2 === 0 ? -1 : 1) * (1.2 + (i % 3) * 0.6)}deg)` : undefined,
                      }}
                    >
                      {tile}
                    </div>
                  )
                })}
              </div>
            </section>
          )
        }

        return (
          <section className={visClass(hideOnMobile, hideOnDesktop)} style={{ padding: framed ? 'clamp(2rem,5vw,3.75rem) clamp(1.25rem,3vw,3rem)' : 'clamp(1.5rem,4vw,3rem) clamp(1.25rem,2.5vw,2.5rem)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(${size}, 1fr))`, gap, alignItems: 'start' }}>
              {valid.map((img: any, i: number) =>
                framed ? (
                  <div key={i} className={frameClass} style={{ transform: `rotate(${(i % 2 === 0 ? -1 : 1) * (1.2 + (i % 3) * 0.6)}deg)` }}>
                    <PageImage loading="lazy" decoding="async" src={img.url} alt="" style={{ width: '100%', aspectRatio: aspect, objectFit: 'cover' }} />
                  </div>
                ) : (
                  <PageImage loading="lazy" decoding="async" key={i} src={img.url} alt="" style={{ width: '100%', aspectRatio: aspect, objectFit: 'cover', borderRadius: '2px' }} />
                )
              )}
            </div>
          </section>
        )
      },
    },

    // ------------------------------------------------------- PortfolioGrid
    // Live-bound to the real photos collection by category, unlike
    // PhotoGallery above (which is a manually-picked, static list of
    // images baked into the page content). This is what lets /portfolio's
    // category pages be promoted to the block editor (see TYN-341 phase 2)
    // without losing the real, always-current photo grid - matching
    // Pixieset's reference, where the Portfolio pages are ordinary editable
    // canvases with a live photo grid inside, not a locked preview.
    //
    // resolveData (not a plain fetch inside render) so that public pages can
    // fill the same props from the database (resolveBlockData.ts). The editor
    // fetches the dedicated
    // /api/portfolio-photos route rather than Payload's own /api/photos:
    // the Photos collection has no public `read` access (confirmed - a
    // direct request returns 403), and even if it did, that endpoint
    // returns every field on every photo where this only needs a handful
    // for display. /api/portfolio-photos runs the same local-API query the
    // hardcoded category pages already use, just exposed as a small public,
    // read-only, category-scoped JSON endpoint.
    PortfolioGrid: {
      label: 'Portfolio Photo Grid',
      fields: {
        category: {
          type: 'select',
          label: 'Category',
          options: [
            { label: 'All', value: 'all' },
            { label: 'Portraits', value: 'portraits' },
            { label: 'Family', value: 'families' },
            { label: 'Weddings', value: 'weddings' },
            { label: 'Couples', value: 'couples' },
            { label: 'Brands', value: 'brands' },
          ],
        },
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: { category: 'portraits', ...styleDefaults, ...responsiveDefaults },
      resolveData: async ({ props }: any) => {
        const category = props.category ?? 'portraits'
        try {
          const res = await fetch(`/api/portfolio-photos?category=${category}`)
          if (!res.ok) return { props: { resolvedPhotos: [] } }
          const data = await res.json()
          return { props: { resolvedPhotos: data.photos ?? [] } }
        } catch {
          return { props: { resolvedPhotos: [] } }
        }
      },
      render: ({ resolvedPhotos, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop }: any) => (
        <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
          <CategoryPhotoGrid photos={resolvedPhotos ?? []} />
        </Section>
      ),
    },

    // ----------------------------------------------------------- AlbumGrid
    // Sibling of PortfolioGrid above, for categories (today, only Weddings)
    // where the real page shows real Gallery album cards - cover photo,
    // preview thumbnails, title, photo count, each linking to
    // /portfolio/[slug] - rather than a plain photo grid. Same resolveData
    // pattern, fetching the dedicated /api/portfolio-albums route (Payload's
    // own /api/galleries REST route also has no public `read` access -
    // confirmed the same way as /api/photos). Reuses the exact album-card
    // component (AlbumGridComponent) the old /portfolio/weddings page used,
    // so there is one markup implementation, not two.
    AlbumGrid: {
      label: 'Album Grid',
      fields: {
        category: {
          type: 'select',
          label: 'Category',
          options: [
            { label: 'Weddings', value: 'weddings' },
            { label: 'Portraits', value: 'portraits' },
            { label: 'Family', value: 'families' },
            { label: 'Couples', value: 'couples' },
            { label: 'Brands', value: 'brands' },
          ],
        },
        // Rising Roots "portfolio-scrolling": the same album cards in one
        // row that scrolls sideways. Grid stays the default so pages that
        // already use this block do not change.
        layout: {
          type: 'radio' as const,
          label: 'Layout',
          options: [
            { label: 'Grid', value: 'grid' },
            { label: 'Scrolling strip', value: 'strip' },
          ],
        },
        heading: { type: 'text', label: 'Heading above the albums (optional)' },
        subtext: { type: 'text', label: 'Line under the heading (optional)' },
        buttonText: { type: 'text', label: 'Button text (optional)' },
        buttonHref: { type: 'text', label: 'Button link' },
        hideUntilFilled: hideUntilFilledField,
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: { category: 'weddings', layout: 'grid', heading: '', subtext: '', buttonText: '', buttonHref: '/portfolio', hideUntilFilled: false, ...styleDefaults, ...responsiveDefaults },
      resolveData: async ({ props }: any) => {
        const category = props.category ?? 'weddings'
        try {
          const res = await fetch(`/api/portfolio-albums?category=${category}`)
          if (!res.ok) return { props: { resolvedAlbums: [] } }
          const data = await res.json()
          return { props: { resolvedAlbums: data.albums ?? [] } }
        } catch {
          return { props: { resolvedAlbums: [] } }
        }
      },
      render: ({ resolvedAlbums, layout, heading, subtext, buttonText, buttonHref, hideUntilFilled, puck, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop }: any) => {
        const albums = resolvedAlbums ?? []
        const hasAlbums = albums.length > 0
        return (
          <GateEmpty hide={hideUntilFilled} empty={albumsIsEmpty(albums)} editing={puck?.isEditing} label="albums">
            <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
              {hasAlbums && heading && <h2 style={{ ...headingStyle(), textAlign: 'center' }}>{heading}</h2>}
              {hasAlbums && heading && subtext && <p style={{ color: C.detail, textAlign: 'center', margin: '0.75rem 0 0' }}>{subtext}</p>}
              <AlbumGridComponent albums={albums} layout={layout === 'strip' ? 'strip' : 'grid'} hideHeading={Boolean(heading)} />
              {hasAlbums && buttonText && (
                <div style={{ textAlign: 'center' }}>
                  <a href={buttonHref || '#'} {...btnProps()}>{buttonText}</a>
                </div>
              )}
            </Section>
          </GateEmpty>
        )
      },
    },

    // ----------------------------------------------------------- LiveBlog
    // TYN-341 phase 6: live-bound to the real posts collection, making
    // /blog promotable. Unlike the other Live* blocks, this reuses
    // BlogClient.tsx directly (not a newly-extracted shared component) -
    // it was already a self-contained 'use client' component taking only
    // posts/categories props with no server-only dependency, so the same
    // category-filter + Load More behavior works identically here and on
    // the hardcoded page with zero markup duplication. Fetches
    // /api/public-posts rather than Payload's own /api/posts (requires
    // auth), same reasoning as every other Live* block's route.
    LiveBlog: {
      label: 'Blog Posts (Live)',
      fields: {
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: { ...styleDefaults, ...responsiveDefaults },
      resolveData: async () => {
        try {
          const res = await fetch('/api/public-posts')
          if (!res.ok) return { props: { resolvedPosts: [], resolvedCategories: [] } }
          const data = await res.json()
          return { props: { resolvedPosts: data.posts ?? [], resolvedCategories: data.categories ?? [] } }
        } catch {
          return { props: { resolvedPosts: [], resolvedCategories: [] } }
        }
      },
      render: ({ resolvedPosts, resolvedCategories, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop }: any) => (
        <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
          <BlogClientComponent posts={resolvedPosts ?? []} categories={resolvedCategories ?? []} />
        </Section>
      ),
    },

    // ------------------------------------------------------- PhotoCarousel
    PhotoCarousel: {
      label: 'Photo Carousel',
      fields: {
        heading: { type: 'text', label: 'Heading (optional)' },
        images: {
          type: 'array',
          label: 'Photos',
          arrayFields: { url: imageField('Image') },
          defaultItemProps: { url: '' },
          getItemSummary: (item: any) => item?.url || 'Photo',
        },
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: { heading: '', images: [], ...styleDefaults, ...responsiveDefaults },
      render: ({ heading, images, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop, puck }: any) => {
        const valid = (images ?? []).filter((i: any) => i?.url)
        if (valid.length === 0 && !puck?.isEditing) return <></>
        return (
          <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
            {heading && <h2 style={{ ...headingStyle(), textAlign: 'center', marginBottom: '1.5rem' }}>{heading}</h2>}
            {valid.length === 0 ? (
              <p style={{ color: C.detail, textAlign: 'center' }}>Add photos to populate the carousel.</p>
            ) : (
              <PhotoCarouselBlock images={valid} />
            )}
          </Section>
        )
      },
    },

    // ---------------------------------------------------------- ImageGrid
    ImageGrid: {
      label: 'Image Grid',
      fields: {
        images: {
          type: 'array',
          label: 'Photos',
          arrayFields: { url: imageField('Image') },
          defaultItemProps: { url: '' },
          getItemSummary: (item: any) => item?.url || 'Photo',
        },
        columns: {
          type: 'select',
          label: 'Columns',
          options: [
            { label: '2 columns', value: '2' },
            { label: '3 columns', value: '3' },
            { label: '4 columns', value: '4' },
          ],
        },
        aspect: {
          type: 'select',
          label: 'Shape',
          options: [
            { label: 'Portrait', value: '4 / 5' },
            { label: 'Square', value: '1 / 1' },
            { label: 'Landscape', value: '3 / 2' },
          ],
        },
        gap: {
          type: 'select',
          label: 'Gap',
          options: [
            { label: 'None', value: '0' },
            { label: 'Small', value: '0.5rem' },
            { label: 'Medium', value: '1rem' },
            { label: 'Large', value: '2rem' },
          ],
        },
        ...responsiveFields,
      },
      defaultProps: { images: [], columns: '3', aspect: '1 / 1', gap: '0.5rem', ...responsiveDefaults },
      render: ({ images, columns, aspect, gap, hideOnMobile, hideOnDesktop, puck }: any) => {
        const valid = (images ?? []).filter((i: any) => i?.url)
        if (valid.length === 0 && !puck?.isEditing) return <></>
        return (
          <section className={visClass(hideOnMobile, hideOnDesktop)} style={{ padding: 'clamp(1.5rem,4vw,3rem) clamp(1.25rem,2.5vw,2.5rem)' }}>
            {valid.length === 0 ? (
              <p style={{ color: C.detail, textAlign: 'center' }}>Add photos to populate the grid.</p>
            ) : (
              <div className="pk-cols-grid" style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, 1fr)`, gap }}>
                {valid.map((img: any, i: number) => (
                  <PageImage loading="lazy" decoding="async" key={i} src={img.url} alt="" style={{ width: '100%', aspectRatio: aspect, objectFit: 'cover' }} />
                ))}
              </div>
            )}
          </section>
        )
      },
    },

    // ------------------------------------------------- FreeformPhotoCanvas
    // TYN-341: Tynnell wants a photo to land exactly where she drops it, not
    // snapped into a preset grid cell. Position/size are percentages of the
    // canvas (not pixels), so placement holds up responsively. Dragging and
    // resizing happen in the Fields sidebar (FreeformPhotoCanvasField), not
    // by manipulating this render directly - see that file for why. Adding
    // this as a block (rather than baking it into one page) is what makes it
    // available on every existing and future builder page, per the request.
    FreeformPhotoCanvas: {
      label: 'Freeform Photo Canvas',
      fields: {
        photos: {
          type: 'custom',
          label: 'Photos',
          render: ({ value, onChange }: any) => <FreeformPhotoCanvasField value={value} onChange={onChange} />,
        },
        canvasHeight: {
          type: 'select',
          label: 'Canvas height',
          options: [
            { label: 'Short', value: '45vh' },
            { label: 'Medium', value: '65vh' },
            { label: 'Tall', value: '90vh' },
          ],
        },
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: { photos: [], canvasHeight: '65vh', ...styleDefaults, ...responsiveDefaults },
      render: ({ photos, canvasHeight, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop, puck }: any) => {
        const valid = (photos ?? []).filter((p: any) => p?.url)
        if (valid.length === 0 && !puck?.isEditing) return <></>
        return (
          <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
            <div style={{ position: 'relative', width: '100%', height: canvasHeight }}>
              {valid.length === 0 ? (
                <p style={{ color: C.detail, textAlign: 'center' }}>Add photos in the Fields panel, then drag them into place.</p>
              ) : (
                valid.map((p: any) => {
                  // Full image-control parity with the Background Image treatment
                  // (TYN-351): focal point, opacity, color overlay, optional link.
                  const Wrapper = p.anchorHref ? 'a' : 'div'
                  return (
                    <Wrapper
                      key={p.id}
                      {...(p.anchorHref ? { href: p.anchorHref } : {})}
                      style={{
                        position: 'absolute',
                        left: `${p.x}%`,
                        top: `${p.y}%`,
                        width: `${p.width}%`,
                        height: `${p.height}%`,
                        transform: p.rotate ? `rotate(${p.rotate}deg)` : undefined,
                        display: 'block',
                      }}
                    >
                      <PageImage
                        src={p.url}
                        alt={p.alt ?? ''}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          objectPosition: `${p.focalX ?? 50}% ${p.focalY ?? 50}%`,
                          opacity: (p.imageOpacity ?? 100) / 100,
                          display: 'block',
                        }}
                      />
                      {(p.overlayOpacity ?? 0) > 0 && (
                        <div style={{ position: 'absolute', inset: 0, background: p.overlayColor ?? '#000000', opacity: (p.overlayOpacity ?? 0) / 100 }} />
                      )}
                    </Wrapper>
                  )
                })
              )}
            </div>
          </Section>
        )
      },
    },

    // ------------------------------------------------------- FreeformSection
    // TYN-355: Pixieset-style freeform canvas - unlike every other section,
    // this one holds a real Puck `slot` field (`elements`) so children are
    // genuine registered components (TextElement/ImageElement/ButtonElement/
    // ShapeElement below), each individually draggable/resizable directly on
    // the canvas via FreeformElementToolbar.tsx (wired through BuilderOverlay
    // in EditorClient.tsx), not a hand-rolled parallel data structure. New
    // elements are added via AddElementPanel.tsx, shown next to this section's
    // own hover toolbar (SectionHoverToolbar, unchanged - handles Settings/
    // Duplicate/Delete/Move for the section itself same as every other block).
    //
    // canvasHeight is a fixed stage size (Short/Medium/Tall), matching
    // FreeformPhotoCanvas's own convention, rather than auto-growing to fit
    // content - overflow is clipped so elements dragged past the edge don't
    // spill into the next section.
    FreeformSection: {
      label: 'Freeform Section',
      fields: {
        canvasHeight: {
          type: 'select',
          label: 'Canvas height',
          options: [
            { label: 'Short', value: '45vh' },
            { label: 'Medium', value: '65vh' },
            { label: 'Tall', value: '90vh' },
            { label: 'Full screen', value: '100vh' },
          ],
        },
        elements: { type: 'slot' },
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: { canvasHeight: '65vh', elements: [], ...styleDefaults, ...responsiveDefaults },
      render: ({ elements: Elements, canvasHeight, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop, navHero }: any) => (
        <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} bleed={canvasIsEdgeToEdge({ canvasHeight, spacing })} className={visClass(hideOnMobile, hideOnDesktop)}>
          <div className={canvasHeight === '100vh' ? 'freeform-canvas pk-canvas-full' : 'freeform-canvas'} data-freeform-backdrop={backgroundImage ? '' : undefined} data-nav-hero={navHero ? '' : undefined} style={{ position: 'relative', width: '100%', height: canvasHeight, overflow: 'hidden' }}>
            <Elements />
          </div>
        </Section>
      ),
    },

    // ---------------------------------------------------------- TextElement
    // Freeform child element (FreeformSection only - see comment above).
    // Position (x/y/width/height/rotate, percent-of-canvas) is intentionally
    // absent from `fields`: it's not meant to be typed into the sidebar, only
    // set by dragging/resizing directly on the canvas via FreeformElementToolbar.
    TextElement: {
      label: 'Text',
      fields: {
        text: { type: 'textarea', label: 'Text' },
        variant: {
          type: 'select',
          label: 'Style',
          options: [
            { label: 'Body text', value: 'body' },
            { label: 'Heading', value: 'heading' },
            { label: 'Eyebrow (small label)', value: 'eyebrow' },
          ],
        },
        align: alignField,
        textColour: {
          type: 'select',
          label: 'Text color',
          options: [
            { label: 'Automatic (light over a photo)', value: 'auto' },
            { label: 'Light', value: 'light' },
            { label: 'Theme colors', value: 'theme' },
          ],
        },
      },
      defaultProps: { text: 'Tell your story here.', variant: 'body', align: 'left', textColour: 'auto', x: 8, y: 8, width: 40, height: 20, rotate: 0 },
      render: ({ text, variant, align, textColour, x, y, width, height, rotate, pageHeading }: any) => {
        // pageHeading is set per request (markPageHeading), never saved: this text is the
        // page's main heading.
        const Tag = pageHeading ? 'h1' : 'p'
        // Reuses the same shared style helpers every other block's heading/
        // eyebrow/body text already renders with, so a converted heading
        // (see freeformConversions.ts) actually reads as a heading rather
        // than plain paragraph text.
        const style =
          variant === 'heading'
            ? headingStyle('clamp(1.4rem, 3vw, 2.25rem)')
            : variant === 'eyebrow'
              ? eyebrowStyle
              : { color: C.body, fontSize: '1.05rem', lineHeight: 1.6, fontFamily: BODY_FONT }
        return (
          // Words that need more lines than the box was drawn with (a phone is narrow) run on
          // below it. A fixed, scrolling box looks like the sentence was cut off.
          <div style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: `${width}%`, height: `${height}%`, transform: rotate ? `rotate(${rotate}deg)` : undefined, textAlign: align, overflow: 'visible' }}>
            {/* Saved text from before the control has no value, which counts as automatic:
                FREEFORM_CSS turns it light when it sits on a photo. */}
            <Tag data-freeform-text={textColour || 'auto'} style={{ ...style, ...(textColour === 'light' && { color: HERO_TEXT }), whiteSpace: 'pre-wrap', margin: 0 }}>{text}</Tag>
          </div>
        )
      },
    },

    // --------------------------------------------------------- ImageElement
    // Freeform child element - image controls ported verbatim from
    // FreeformPhotoCanvas's per-photo render (focal point, opacity, overlay,
    // optional link), the closest existing analog.
    ImageElement: {
      label: 'Image',
      fields: {
        url: imageField('Image'),
        alt: { type: 'text', label: 'Alt text' },
        focalX: { type: 'number', label: 'Focal point X (%)' },
        focalY: { type: 'number', label: 'Focal point Y (%)' },
        imageOpacity: { type: 'number', label: 'Image opacity (%)' },
        overlayOpacity: { type: 'number', label: 'Overlay opacity (%)' },
        overlayColor: { type: 'text', label: 'Overlay color' },
        anchorHref: { type: 'text', label: 'Link (optional)' },
        // TYN-347: extra photos crossfade behind the overlay on a timer, so a
        // full-bleed hero image becomes an auto-rotating carousel while the
        // text and buttons layered over it stay where they are.
        rotatePhotos: {
          type: 'array',
          label: 'More photos to rotate through (optional)',
          arrayFields: {
            url: imageField('Photo'),
            // Blank uses the main photo's focal point.
            focalX: { type: 'number', label: 'Focal point X (%), blank = same as main photo' },
            focalY: { type: 'number', label: 'Focal point Y (%), blank = same as main photo' },
          },
          defaultItemProps: { url: '' },
          getItemSummary: (item: any) => item?.url || 'Photo',
        },
        // The first option must match the render's fallback below: an element
        // saved without this value shows the first option in the editor.
        rotateSeconds: {
          type: 'select',
          label: 'Time on each photo',
          options: [
            { label: '6 seconds', value: 6 },
            { label: '8 seconds', value: 8 },
            { label: '10 seconds', value: 10 },
            { label: '12 seconds', value: 12 },
          ],
        },
      },
      defaultProps: {
        url: '', alt: '', focalX: 50, focalY: 50, imageOpacity: 100, overlayOpacity: 0, overlayColor: '#000000', anchorHref: '',
        rotatePhotos: [], rotateSeconds: 6,
        x: 8, y: 8, width: 40, height: 40, rotate: 0,
      },
      render: ({ url, alt, focalX, focalY, imageOpacity, overlayOpacity, overlayColor, anchorHref, rotatePhotos, rotateSeconds, x, y, width, height, rotate, puck }: any) => {
        if (!url && !puck?.isEditing) return <></>
        const Wrapper = anchorHref ? 'a' : 'div'
        const imgStyle = {
          objectPosition: `${focalX ?? 50}% ${focalY ?? 50}%`,
          opacity: (imageOpacity ?? 100) / 100,
        }
        const num = (v: unknown) => (typeof v === 'number' && !Number.isNaN(v) ? v : undefined)
        const photos = [
          { url },
          ...(rotatePhotos ?? [])
            .filter((p: any) => p?.url)
            .map((p: any) => ({
              url: p.url,
              objectPosition: `${num(p.focalX) ?? focalX ?? 50}% ${num(p.focalY) ?? focalY ?? 50}%`,
            })),
        ]
        return (
          <Wrapper
            // A photo covering (nearly) the whole canvas: words over it need to be light.
            {...(url && width >= 90 && height >= 90 ? { 'data-freeform-photo': '' } : {})}
            {...(anchorHref ? { href: anchorHref } : {})}
            style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: `${width}%`, height: `${height}%`, transform: rotate ? `rotate(${rotate}deg)` : undefined, display: 'block' }}
          >
            {url ? (
              <>
                {photos.length > 1 ? (
                  <ImageSlideshowBlock images={photos} intervalMs={(rotateSeconds ?? 6) * 1000} alt={alt ?? ''} imgStyle={imgStyle} pauseForReducedMotion />
                ) : (
                  <PageImage
                    src={url}
                    alt={alt ?? ''}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', ...imgStyle }}
                  />
                )}
                {(overlayOpacity ?? 0) > 0 && (
                  <div style={{ position: 'absolute', inset: 0, background: overlayColor ?? '#000000', opacity: (overlayOpacity ?? 0) / 100 }} />
                )}
              </>
            ) : (
              <div style={{ width: '100%', height: '100%', background: C.accent, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.detail, fontSize: '0.75rem', textAlign: 'center', padding: '0.5rem' }}>
                Choose an image
              </div>
            )}
          </Wrapper>
        )
      },
    },

    // -------------------------------------------------------- ButtonElement
    // Freeform child element - new (no standalone equivalent existed before;
    // CTA's button is baked into that block's own layout). Reuses the shared
    // btnStyle() so it matches every other button on the site.
    ButtonElement: {
      label: 'Button',
      fields: {
        text: { type: 'text', label: 'Button text' },
        href: { type: 'text', label: 'Button link' },
        align: alignField,
      },
      defaultProps: { text: 'Learn More', href: '/contact', align: 'left', x: 8, y: 8, width: 24, height: 10, rotate: 0 },
      render: ({ text, href, align, x, y, width, height, rotate, puck }: any) => !text?.trim() && !puck?.isEditing ? <></> : (
        <div
          style={{
            position: 'absolute', left: `${x}%`, top: `${y}%`, width: `${width}%`, height: `${height}%`,
            transform: rotate ? `rotate(${rotate}deg)` : undefined,
            display: 'flex', alignItems: 'center', justifyContent: align === 'center' ? 'center' : 'flex-start',
          }}
        >
          <a href={href || '#'} {...btnProps({ marginTop: 0 })}>{text}</a>
        </div>
      ),
    },

    // --------------------------------------------------------- ShapeElement
    // Freeform child element - ported from the Shape block, but fills its own
    // positioned box instead of a fixed pixel size + flex alignment.
    ShapeElement: {
      label: 'Shape',
      fields: {
        shapeType: {
          type: 'radio',
          label: 'Shape',
          options: [{ label: 'Rectangle', value: 'rectangle' }, { label: 'Circle', value: 'circle' }],
        },
        color: {
          type: 'select',
          label: 'Color',
          options: [
            { label: 'Heading', value: 'var(--color-heading, #D6D1CE)' },
            { label: 'Detail', value: 'var(--color-detail, #9B9A9A)' },
            { label: 'Button', value: 'var(--color-btn-bg, #9B9A9A)' },
            { label: 'Accent background', value: 'var(--color-bg-accent, #131313)' },
          ],
        },
        opacity: {
          type: 'select',
          label: 'Opacity',
          options: [
            { label: 'Light', value: '0.25' },
            { label: 'Medium', value: '0.6' },
            { label: 'Solid', value: '1' },
          ],
        },
      },
      defaultProps: { shapeType: 'circle', color: 'var(--color-detail, #9B9A9A)', opacity: '0.6', x: 8, y: 8, width: 20, height: 20, rotate: 0 },
      render: ({ shapeType, color, opacity, x, y, width, height, rotate }: any) => (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute', left: `${x}%`, top: `${y}%`, width: `${width}%`, height: `${height}%`,
            transform: rotate ? `rotate(${rotate}deg)` : undefined,
            background: color, opacity: Number(opacity), borderRadius: shapeType === 'circle' ? '50%' : '4px',
          }}
        />
      ),
    },

    // ---------------------------------------------------------- VideoElement
    // Freeform child element - ported from the Video block; height is now
    // drag-controlled (freeformPositionDefaults) instead of a fixed select.
    VideoElement: {
      label: 'Video',
      fields: {
        videoUrl: { type: 'text', label: 'Video URL (YouTube or Vimeo; other video files play only if stored with this site)' },
        autoplay: { type: 'radio', label: 'Autoplay', options: [{ label: 'Off', value: false }, { label: 'On', value: true }] },
        loop: { type: 'radio', label: 'Loop', options: [{ label: 'Off', value: false }, { label: 'On', value: true }] },
        muted: { type: 'radio', label: 'Muted (required for autoplay to work in most browsers)', options: [{ label: 'Off', value: false }, { label: 'On', value: true }] },
      },
      defaultProps: { videoUrl: '', autoplay: false, loop: false, muted: true, ...freeformPositionDefaults },
      render: ({ videoUrl, autoplay, loop, muted, x, y, width, height, rotate, puck }: any) => {
        const embed = parseVideoEmbed(videoUrl)
        if (!embed && !puck?.isEditing) return <></>
        const effectiveMuted = muted || autoplay
        return (
          <div style={{ ...freeformStyle(x, y, width, height, rotate), background: C.accent }}>
            {!embed ? (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.detail, fontSize: '0.85rem' }}>
                Add a video URL
              </div>
            ) : embed.type === 'file' ? (
              <video src={videoUrl} autoPlay={autoplay} loop={loop} muted={effectiveMuted} controls={!autoplay} playsInline style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <iframe
                src={playerSrc(embed, autoplay, loop, effectiveMuted)}
                title="Video"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 'none' }}
              />
            )}
          </div>
        )
      },
    },

    // ----------------------------------------------------------- LineElement
    // Freeform child element - ported from Line; length/margin are dropped
    // since freeform width/height (drag-controlled) replace them.
    LineElement: {
      label: 'Line',
      fields: {
        thickness: { type: 'select', label: 'Thickness', options: [{ label: 'Thin', value: '1px' }, { label: 'Medium', value: '2px' }, { label: 'Thick', value: '4px' }] },
        color: {
          type: 'select',
          label: 'Color',
          options: [
            { label: 'Detail', value: 'var(--color-detail, #9B9A9A)' },
            { label: 'Heading', value: 'var(--color-heading, #D6D1CE)' },
            { label: 'Subtle', value: 'rgba(155,154,154,0.18)' },
          ],
        },
      },
      defaultProps: { thickness: '2px', color: 'var(--color-detail, #9B9A9A)', x: 8, y: 8, width: 40, height: 1, rotate: 0 },
      render: ({ thickness, color, x, y, width, height, rotate }: any) => (
        <div style={{ ...freeformStyle(x, y, width, height, rotate), display: 'flex', alignItems: 'center' }}>
          <div style={{ width: '100%', height: thickness, background: color }} aria-hidden="true" />
        </div>
      ),
    },

    // ------------------------------------------------- ImageCarouselElement
    // Freeform child element - ported from PhotoCarousel + PhotoCarouselBlock
    // (Swiper-based, swipeable) - distinct from ImageSlideshowElement, which
    // has no swipe interaction.
    ImageCarouselElement: {
      label: 'Image Carousel',
      fields: {
        images: {
          type: 'array',
          label: 'Photos',
          arrayFields: { url: imageField('Image') },
          defaultItemProps: { url: '' },
          getItemSummary: (item: any) => item?.url || 'Photo',
        },
      },
      defaultProps: { images: [], ...freeformPositionDefaults, height: 50 },
      render: ({ images, x, y, width, height, rotate, puck }: any) => {
        const valid = (images ?? []).filter((i: any) => i?.url)
        if (valid.length === 0 && !puck?.isEditing) return <></>
        return (
          <div style={freeformStyle(x, y, width, height, rotate)}>
            {valid.length === 0 ? (
              <p style={{ color: C.detail, textAlign: 'center' }}>Add photos to populate the carousel.</p>
            ) : (
              <PhotoCarouselBlock images={valid} />
            )}
          </div>
        )
      },
    },

    // ----------------------------------------------------- ImageGridElement
    // Freeform child element - ported from ImageGrid.
    ImageGridElement: {
      label: 'Image Grid',
      fields: {
        images: {
          type: 'array',
          label: 'Photos',
          arrayFields: { url: imageField('Image') },
          defaultItemProps: { url: '' },
          getItemSummary: (item: any) => item?.url || 'Photo',
        },
        columns: { type: 'select', label: 'Columns', options: [{ label: '2 columns', value: '2' }, { label: '3 columns', value: '3' }, { label: '4 columns', value: '4' }] },
        gap: { type: 'select', label: 'Gap', options: [{ label: 'None', value: '0' }, { label: 'Small', value: '0.5rem' }, { label: 'Medium', value: '1rem' }] },
      },
      defaultProps: { images: [], columns: '2', gap: '0.5rem', ...freeformPositionDefaults, height: 50 },
      render: ({ images, columns, gap, x, y, width, height, rotate, puck }: any) => {
        const valid = (images ?? []).filter((i: any) => i?.url)
        if (valid.length === 0 && !puck?.isEditing) return <></>
        return (
          <div style={{ ...freeformStyle(x, y, width, height, rotate), overflow: 'auto' }}>
            {valid.length === 0 ? (
              <p style={{ color: C.detail, textAlign: 'center' }}>Add photos to populate the grid.</p>
            ) : (
              <div className="pk-cols-grid" style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, 1fr)`, gap, height: '100%' }}>
                {valid.map((img: any, i: number) => (
                  <PageImage key={i} src={img.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ))}
              </div>
            )}
          </div>
        )
      },
    },

    // -------------------------------------------------- ImageSlideshowElement
    // Freeform child element - auto-advancing crossfade, no swipe interaction
    // (see ImageSlideshowBlock.tsx's comment for how this differs from
    // ImageCarouselElement).
    ImageSlideshowElement: {
      label: 'Image Slideshow',
      fields: {
        images: {
          type: 'array',
          label: 'Photos',
          arrayFields: { url: imageField('Image') },
          defaultItemProps: { url: '' },
          getItemSummary: (item: any) => item?.url || 'Photo',
        },
      },
      defaultProps: { images: [], ...freeformPositionDefaults, height: 50 },
      render: ({ images, x, y, width, height, rotate, puck }: any) => {
        const valid = (images ?? []).filter((i: any) => i?.url)
        if (valid.length === 0 && !puck?.isEditing) return <></>
        return (
          <div style={freeformStyle(x, y, width, height, rotate)}>
            {valid.length === 0 ? (
              <p style={{ color: C.detail, textAlign: 'center' }}>Add photos to populate the slideshow.</p>
            ) : (
              <ImageSlideshowBlock images={valid} />
            )}
          </div>
        )
      },
    },

    // -------------------------------------------------- ContactFormElement
    // Freeform child element - ported from ContactFormBlock, keeps the same
    // resolveData for booking-date bounds (TYN-341 phase 5); resolveData works
    // the same way for any component regardless of nesting depth.
    ContactFormElement: {
      label: 'Contact Form',
      fields: {
        eyebrow: { type: 'text', label: 'Eyebrow (optional)' },
        heading: { type: 'text', label: 'Heading (optional)' },
        subtext: { type: 'textarea', label: 'Subtext (optional)' },
      },
      defaultProps: { eyebrow: '', heading: "Let's Connect", subtext: '', ...freeformPositionDefaults, width: 60, height: 70 },
      resolveData: async () => {
        try {
          const res = await fetch('/api/public-booking-dates')
          if (!res.ok) return { props: {} }
          const data = await res.json()
          return { props: { resolvedMinDate: data.minDate, resolvedMaxDate: data.maxDate } }
        } catch {
          return { props: {} }
        }
      },
      render: ({ eyebrow, heading, subtext, resolvedMinDate, resolvedMaxDate, x, y, width, height, rotate }: any) => (
        <div style={{ ...freeformStyle(x, y, width, height, rotate), overflow: 'auto' }}>
          {eyebrow && <p style={{ ...eyebrowStyle, textAlign: 'center' }}>{eyebrow}</p>}
          {heading && <h2 style={{ ...headingStyle('clamp(1.3rem,2.5vw,2rem)'), textAlign: 'center' }}>{heading}</h2>}
          {subtext && <p style={{ marginTop: '0.85rem', marginBottom: '1.5rem', color: C.detail, textAlign: 'center' }}>{subtext}</p>}
          <ContactForm minDate={resolvedMinDate} maxDate={resolvedMaxDate} />
        </div>
      ),
    },

    // ----------------------------------------------------------- MapElement
    // Freeform child element - ported from Map (plain Google Maps
    // output=embed iframe, no API key - see Map's own comment).
    MapElement: {
      label: 'Map',
      fields: {
        address: { type: 'text', label: 'Address or location' },
      },
      defaultProps: { address: 'Los Angeles, CA', ...freeformPositionDefaults, height: 40 },
      render: ({ address, x, y, width, height, rotate, puck }: any) => !address && !puck?.isEditing ? <></> : (
        <div style={freeformStyle(x, y, width, height, rotate)}>
          {address ? (
            <iframe
              src={`https://www.google.com/maps?q=${encodeURIComponent(address)}&output=embed`}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              title="Map"
            />
          ) : (
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.accent, color: C.detail }}>
              Add an address to show the map.
            </div>
          )}
        </div>
      ),
    },

    // ---------------------------------------------------- SocialLinksElement
    // Freeform child element - ported from SocialLinks; align is dropped since
    // freeform x/y positioning replaces it.
    SocialLinksElement: {
      label: 'Social Links',
      fields: {
        instagramUrl: { type: 'text', label: 'Instagram URL' },
        facebookUrl: { type: 'text', label: 'Facebook URL' },
        tiktokUrl: { type: 'text', label: 'TikTok URL' },
        pinterestUrl: { type: 'text', label: 'Pinterest URL' },
        size: { type: 'select', label: 'Icon size', options: [{ label: 'Small', value: '18' }, { label: 'Medium', value: '24' }, { label: 'Large', value: '32' }] },
        color: {
          type: 'select',
          label: 'Icon color',
          options: [
            { label: 'Detail', value: 'var(--color-detail, #9B9A9A)' },
            { label: 'Heading', value: 'var(--color-heading, #D6D1CE)' },
            { label: 'Button', value: 'var(--color-btn-bg, #9B9A9A)' },
          ],
        },
      },
      defaultProps: {
        instagramUrl: 'https://instagram.com/tynnellhollinsphotography', facebookUrl: '', tiktokUrl: 'https://tiktok.com/@tynnellhollinsphotography', pinterestUrl: '',
        size: '24', color: 'var(--color-detail, #9B9A9A)', x: 8, y: 8, width: 30, height: 8, rotate: 0,
      },
      render: ({ instagramUrl, facebookUrl, tiktokUrl, pinterestUrl, size, color, x, y, width, height, rotate }: any) => {
        const links = socialLinkList({ instagramUrl, facebookUrl, tiktokUrl, pinterestUrl })
        const iconSize = Number(size) || 24
        return (
          <div style={{ ...freeformStyle(x, y, width, height, rotate), display: 'flex', alignItems: 'center', gap: '1.1rem' }}>
            {links.map(({ platform, href, label }) => (
              <a key={platform} href={href} target="_blank" rel="noopener noreferrer" aria-label={label} style={{ display: 'flex' }}>
                <SocialIcon platform={platform} size={iconSize} color={color} />
              </a>
            ))}
          </div>
        )
      },
    },

    // -------------------------------------------------- InstagramFeedElement
    // Freeform child element - ported from InstagramFeed (SnapWidget embed).
    InstagramFeedElement: {
      label: 'Instagram Feed',
      fields: {
        embedUrl: { type: 'text', label: 'SnapWidget embed URL (from snapwidget.com, looks like https://snapwidget.com/embed/123456)' },
      },
      defaultProps: { embedUrl: '', ...freeformPositionDefaults, height: 50 },
      render: ({ embedUrl, x, y, width, height, rotate, puck }: any) => !embedUrl && !puck?.isEditing ? <></> : (
        <div style={freeformStyle(x, y, width, height, rotate)}>
          {embedUrl ? (
            <iframe
              src={embedUrl}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
              loading="lazy"
              scrolling="no"
              title="Instagram Feed"
            />
          ) : (
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.accent, color: C.detail, textAlign: 'center', padding: '1rem' }}>
              Add a SnapWidget embed URL to show the feed.
            </div>
          )}
        </div>
      ),
    },

    // ------------------------------------------------------ AccordionElement
    // Freeform child element - ported from Accordion + AccordionBlock.
    AccordionElement: {
      label: 'Accordion',
      fields: {
        heading: { type: 'text', label: 'Heading (optional)' },
        items: {
          type: 'array',
          label: 'Sections',
          arrayFields: { title: { type: 'text', label: 'Title' }, body: { type: 'textarea', label: 'Body' } },
          defaultItemProps: { title: 'A common question', body: 'The answer, in a sentence or two.' },
          getItemSummary: (item: any) => item?.title || 'Section',
        },
      },
      defaultProps: {
        heading: 'Frequently Asked Questions',
        items: [{ title: 'How far in advance should I book?', body: 'Most sessions book 4-8 weeks out - weddings often further ahead.' }],
        ...freeformPositionDefaults, width: 50, height: 50,
      },
      render: ({ heading, items, x, y, width, height, rotate }: any) => (
        <div style={{ ...freeformStyle(x, y, width, height, rotate), overflow: 'auto' }}>
          {heading && <h2 style={{ ...headingStyle('clamp(1.3rem,2.5vw,2rem)'), textAlign: 'center', marginBottom: '1.25rem' }}>{heading}</h2>}
          <AccordionBlock items={items ?? []} />
        </div>
      ),
    },

    // ------------------------------------------------- TypewriterTextElement
    // Freeform child element - ported from TypewriterHeading + TypewriterText.
    TypewriterTextElement: {
      label: 'Typewriter Text',
      fields: {
        prefix: { type: 'text', label: 'Prefix (optional, stays static)' },
        phrases: {
          type: 'array',
          label: 'Phrases (typed one at a time, in a loop)',
          arrayFields: { text: { type: 'text', label: 'Phrase' } },
          defaultItemProps: { text: 'A new phrase' },
          getItemSummary: (item: any) => item?.text || 'Phrase',
        },
        size: {
          type: 'select',
          label: 'Size',
          options: [
            { label: 'Small', value: 'clamp(1.1rem, 2.5vw, 1.5rem)' },
            { label: 'Medium', value: 'clamp(1.6rem, 3.5vw, 2.75rem)' },
            { label: 'Large', value: 'clamp(2rem, 5vw, 3.75rem)' },
          ],
        },
        align: alignField,
      },
      defaultProps: {
        prefix: 'I photograph ',
        phrases: [{ text: 'weddings.' }, { text: 'portraits.' }, { text: 'families.' }],
        size: 'clamp(1.6rem, 3.5vw, 2.75rem)', align: 'center',
        ...freeformPositionDefaults, width: 50,
      },
      render: ({ prefix, phrases, size, align, x, y, width, height, rotate }: any) => (
        <p style={{ ...freeformStyle(x, y, width, height, rotate), ...headingStyle(size), textAlign: align, margin: 0 }}>
          {prefix}
          <TypewriterText phrases={(phrases ?? []).map((p: any) => p.text).filter(Boolean)} />
        </p>
      ),
    },

    // ------------------------------------------------------- FullWidthImage
    FullWidthImage: {
      label: 'Full-Width Image',
      fields: {
        imageUrl: imageField('Image'),
        height: {
          type: 'select',
          label: 'Height',
          options: [
            { label: 'Tall', value: '75vh' },
            { label: 'Medium', value: '55vh' },
            { label: 'Band', value: '38vh' },
          ],
        },
        caption: { type: 'text', label: 'Caption (optional)' },
        ...responsiveFields,
      },
      defaultProps: { imageUrl: '', height: '55vh', caption: '', ...responsiveDefaults },
      render: ({ imageUrl, height, caption, hideOnMobile, hideOnDesktop, navHero }: any) => (
        <section className={visClass(hideOnMobile, hideOnDesktop)} data-nav-hero={navHero && imageUrl ? '' : undefined}>
          <div style={{ position: 'relative', width: '100%', height, background: C.accent }}>
            {imageUrl && (
              <PageImage opening={navHero} src={imageUrl} alt={caption || ''} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
            )}
          </div>
          {caption && <p style={{ textAlign: 'center', color: C.detail, fontSize: '0.78rem', padding: '0.75rem 1rem 0', margin: 0 }}>{caption}</p>}
        </section>
      ),
    },

    // ----------------------------------------------------------------- Video
    Video: {
      label: 'Video',
      fields: {
        videoUrl: { type: 'text', label: 'Video URL (YouTube or Vimeo; other video files play only if stored with this site)' },
        height: {
          type: 'select',
          label: 'Height',
          options: [
            { label: 'Tall', value: '75vh' },
            { label: 'Medium', value: '55vh' },
            { label: 'Band', value: '38vh' },
          ],
        },
        autoplay: {
          type: 'radio',
          label: 'Autoplay',
          options: [{ label: 'Off', value: false }, { label: 'On', value: true }],
        },
        loop: {
          type: 'radio',
          label: 'Loop',
          options: [{ label: 'Off', value: false }, { label: 'On', value: true }],
        },
        muted: {
          type: 'radio',
          label: 'Muted (required for autoplay to work in most browsers)',
          options: [{ label: 'Off', value: false }, { label: 'On', value: true }],
        },
        ...responsiveFields,
      },
      defaultProps: { videoUrl: '', height: '55vh', autoplay: false, loop: false, muted: true, ...responsiveDefaults },
      render: ({ videoUrl, height, autoplay, loop, muted, hideOnMobile, hideOnDesktop, puck }: any) => {
        const embed = parseVideoEmbed(videoUrl)
        if (!embed && !puck?.isEditing) return <></>
        // Browsers block audible autoplay outright, so autoplay always implies
        // muted regardless of the field value - otherwise the video would
        // simply fail to play rather than play with sound.
        const effectiveMuted = muted || autoplay
        return (
          <section className={visClass(hideOnMobile, hideOnDesktop)}>
            <div style={{ position: 'relative', width: '100%', height, background: C.accent }}>
              {!embed ? (
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.detail, fontSize: '0.85rem' }}>
                  Add a video URL
                </div>
              ) : embed.type === 'file' ? (
                <video
                  src={videoUrl}
                  autoPlay={autoplay}
                  loop={loop}
                  muted={effectiveMuted}
                  controls={!autoplay}
                  playsInline
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <iframe
                  src={playerSrc(embed, autoplay, loop, effectiveMuted)}
                  title="Video"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 'none' }}
                />
              )}
            </div>
          </section>
        )
      },
    },
    Shape: {
      label: 'Shape',
      fields: {
        shapeType: {
          type: 'radio',
          label: 'Shape',
          options: [{ label: 'Rectangle', value: 'rectangle' }, { label: 'Circle', value: 'circle' }],
        },
        size: {
          type: 'select',
          label: 'Size',
          options: [
            { label: 'Small', value: '80px' },
            { label: 'Medium', value: '160px' },
            { label: 'Large', value: '280px' },
          ],
        },
        color: {
          type: 'select',
          label: 'Color',
          options: [
            { label: 'Heading', value: 'var(--color-heading, #D6D1CE)' },
            { label: 'Detail', value: 'var(--color-detail, #9B9A9A)' },
            { label: 'Button', value: 'var(--color-btn-bg, #9B9A9A)' },
            { label: 'Accent background', value: 'var(--color-bg-accent, #131313)' },
          ],
        },
        opacity: {
          type: 'select',
          label: 'Opacity',
          options: [
            { label: 'Light', value: '0.25' },
            { label: 'Medium', value: '0.6' },
            { label: 'Solid', value: '1' },
          ],
        },
        align: alignField,
        ...responsiveFields,
      },
      defaultProps: {
        shapeType: 'circle',
        size: '160px',
        color: 'var(--color-detail, #9B9A9A)',
        opacity: '0.6',
        align: 'center',
        ...responsiveDefaults,
      },
      render: ({ shapeType, size, color, opacity, align, hideOnMobile, hideOnDesktop }: any) => (
        <div
          className={visClass(hideOnMobile, hideOnDesktop)}
          style={{ padding: 'clamp(1rem,3vw,2rem)', display: 'flex', justifyContent: align === 'center' ? 'center' : 'flex-start' }}
        >
          <div
            style={{ width: size, height: size, background: color, opacity: Number(opacity), borderRadius: shapeType === 'circle' ? '50%' : '4px' }}
            aria-hidden="true"
          />
        </div>
      ),
    },

    // ------------------------------------------------------------------ Line
    Line: {
      label: 'Line',
      fields: {
        orientation: {
          type: 'radio',
          label: 'Orientation',
          options: [{ label: 'Horizontal', value: 'horizontal' }, { label: 'Vertical', value: 'vertical' }],
        },
        thickness: {
          type: 'select',
          label: 'Thickness',
          options: [
            { label: 'Thin', value: '1px' },
            { label: 'Medium', value: '2px' },
            { label: 'Thick', value: '4px' },
          ],
        },
        length: {
          type: 'select',
          label: 'Length',
          options: [
            { label: 'Narrow', value: '160px' },
            { label: 'Medium', value: '360px' },
            { label: 'Full', value: '100%' },
          ],
        },
        color: {
          type: 'select',
          label: 'Color',
          options: [
            { label: 'Detail', value: 'var(--color-detail, #9B9A9A)' },
            { label: 'Heading', value: 'var(--color-heading, #D6D1CE)' },
            { label: 'Subtle', value: 'rgba(155,154,154,0.18)' },
          ],
        },
        margin: {
          type: 'select',
          label: 'Margin',
          options: [
            { label: 'Compact', value: SPACING.compact },
            { label: 'Normal', value: SPACING.normal },
            { label: 'Spacious', value: SPACING.spacious },
          ],
        },
        ...responsiveFields,
      },
      defaultProps: {
        orientation: 'horizontal',
        thickness: '1px',
        length: '100%',
        color: 'var(--color-detail, #9B9A9A)',
        margin: SPACING.normal,
        ...responsiveDefaults,
      },
      render: ({ orientation, thickness, length, color, margin, hideOnMobile, hideOnDesktop }: any) => {
        const horizontal = orientation !== 'vertical'
        return (
          <div
            className={visClass(hideOnMobile, hideOnDesktop)}
            style={{ display: 'flex', justifyContent: 'center', padding: horizontal ? `${margin} 0` : `0 ${margin}` }}
          >
            <div
              style={
                horizontal
                  ? { width: length, height: thickness, background: color }
                  : { width: thickness, height: length === '100%' ? '4rem' : length, background: color }
              }
              aria-hidden="true"
            />
          </div>
        )
      },
    },

    // ----------------------------------------------------------- SocialLinks
    SocialLinks: {
      label: 'Social Links',
      fields: {
        instagramUrl: { type: 'text', label: 'Instagram URL' },
        facebookUrl: { type: 'text', label: 'Facebook URL' },
        tiktokUrl: { type: 'text', label: 'TikTok URL' },
        pinterestUrl: { type: 'text', label: 'Pinterest URL' },
        size: {
          type: 'select',
          label: 'Icon size',
          options: [
            { label: 'Small', value: '18' },
            { label: 'Medium', value: '24' },
            { label: 'Large', value: '32' },
          ],
        },
        color: {
          type: 'select',
          label: 'Icon color',
          options: [
            { label: 'Detail', value: 'var(--color-detail, #9B9A9A)' },
            { label: 'Heading', value: 'var(--color-heading, #D6D1CE)' },
            { label: 'Button', value: 'var(--color-btn-bg, #9B9A9A)' },
          ],
        },
        align: alignField,
        ...responsiveFields,
      },
      defaultProps: {
        // Pre-filled with the same handles the site footer currently links to
        // (components/Footer/Footer.tsx) - editable per-instance since Site
        // Config's social fields aren't wired into the live site yet (TYN-326).
        instagramUrl: 'https://instagram.com/tynnellhollinsphotography',
        facebookUrl: '',
        tiktokUrl: 'https://tiktok.com/@tynnellhollinsphotography',
        pinterestUrl: '',
        size: '24',
        color: 'var(--color-detail, #9B9A9A)',
        align: 'center',
        ...responsiveDefaults,
      },
      render: ({ instagramUrl, facebookUrl, tiktokUrl, pinterestUrl, size, color, align, hideOnMobile, hideOnDesktop }: any) => {
        const links = socialLinkList({ instagramUrl, facebookUrl, tiktokUrl, pinterestUrl })

        if (links.length === 0) return <></>
        const iconSize = Number(size) || 24

        return (
          <div
            className={visClass(hideOnMobile, hideOnDesktop)}
            style={{ padding: 'clamp(1rem,3vw,2rem)', display: 'flex', gap: '1.1rem', justifyContent: align === 'center' ? 'center' : 'flex-start' }}
          >
            {links.map(({ platform, href, label }) => (
              <a key={platform} href={href} target="_blank" rel="noopener noreferrer" aria-label={label} style={{ display: 'flex' }}>
                <SocialIcon platform={platform} size={iconSize} color={color} />
              </a>
            ))}
          </div>
        )
      },
    },

    // -------------------------------------------------------------------- Map
    // Plain Google Maps "output=embed" iframe (TYN-333) - no API key, no JS
    // map library, so this costs nothing and can't fail on a missing/rotated
    // key. Zoom/style customization isn't available on this embed form, which
    // is the deliberate tradeoff for zero setup and zero recurring cost.
    Map: {
      label: 'Map',
      fields: {
        heading: { type: 'text', label: 'Heading (optional)' },
        address: { type: 'text', label: 'Address or location' },
        height: {
          type: 'select',
          label: 'Height',
          options: [
            { label: 'Tall', value: '480px' },
            { label: 'Medium', value: '380px' },
            { label: 'Short', value: '280px' },
          ],
        },
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: {
        heading: '',
        address: 'Los Angeles, CA',
        height: '380px',
        ...styleDefaults,
        ...responsiveDefaults,
      },
      render: ({ heading, address, height, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop, puck }: any) => !address && !puck?.isEditing ? <></> : (
        <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
          {heading && <h2 style={{ ...headingStyle(), textAlign: 'center', marginBottom: '1.5rem' }}>{heading}</h2>}
          <div style={{ position: 'relative', width: '100%', height }}>
            {address ? (
              <iframe
                src={`https://www.google.com/maps?q=${encodeURIComponent(address)}&output=embed`}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                title={heading || 'Map'}
              />
            ) : (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.accent, color: C.detail }}>
                Add an address to show the map.
              </div>
            )}
          </div>
        </Section>
      ),
    },
    // --------------------------------------------------------- InstagramFeed
    // Third-party embed (TYN-335), not Instagram's own Graph API - avoids
    // registering a developer app and refreshing an access token forever.
    // Standardized on SnapWidget specifically because its default embed is a
    // plain iframe (no injected <script>, so no CSP script-src loosening
    // needed) with a free tier. Switching providers later means updating
    // both this block's help text and the snapwidget.com CSP frame-src entry
    // in next.config.mjs.
    InstagramFeed: {
      label: 'Instagram Feed',
      fields: {
        heading: { type: 'text', label: 'Heading (optional)' },
        embedUrl: { type: 'text', label: 'SnapWidget embed URL (from snapwidget.com, looks like https://snapwidget.com/embed/123456)' },
        height: {
          type: 'select',
          label: 'Height',
          options: [
            { label: 'Tall', value: '600px' },
            { label: 'Medium', value: '450px' },
            { label: 'Short', value: '300px' },
          ],
        },
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: {
        heading: '',
        embedUrl: '',
        height: '450px',
        ...styleDefaults,
        ...responsiveDefaults,
      },
      render: ({ heading, embedUrl, height, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop, puck }: any) => !embedUrl && !puck?.isEditing ? <></> : (
        <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
          {heading && <h2 style={{ ...headingStyle(), textAlign: 'center', marginBottom: '1.5rem' }}>{heading}</h2>}
          <div style={{ position: 'relative', width: '100%', height }}>
            {embedUrl ? (
              <iframe
                src={embedUrl}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
                loading="lazy"
                scrolling="no"
                title={heading || 'Instagram Feed'}
              />
            ) : (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.accent, color: C.detail, textAlign: 'center', padding: '1rem' }}>
                Add a SnapWidget embed URL to show the feed.
              </div>
            )}
          </div>
        </Section>
      ),
    },

    // ------------------------------------------------------------ TikTokFeed
    // Same third-party-widget decision as InstagramFeed (TYN-335) - a
    // developer-app + token setup is a maintenance burden neither ticket's
    // scope wanted. Unlike SnapWidget for Instagram, there isn't one single
    // dominant iframe-native TikTok widget provider to standardize on with
    // full confidence, so this field is intentionally generic ("widget embed
    // URL") rather than named to one brand. Defaulted the CSP frame-src entry
    // to Elfsight (apps.elfsight.com), a widely-used social-feed widget
    // platform that supports TikTok - flagged as a best-effort default that
    // may need swapping for whichever specific provider Tynnell ends up
    // using, the same way the Video/Map/Instagram blocks' CSP entries are
    // each tied to one concrete origin.
    TikTokFeed: {
      label: 'TikTok Feed',
      fields: {
        heading: { type: 'text', label: 'Heading (optional)' },
        embedUrl: { type: 'text', label: 'Widget embed URL (iframe URL from a TikTok feed widget provider, e.g. Elfsight)' },
        height: {
          type: 'select',
          label: 'Height',
          options: [
            { label: 'Tall', value: '600px' },
            { label: 'Medium', value: '450px' },
            { label: 'Short', value: '300px' },
          ],
        },
        ...styleFields,
        ...responsiveFields,
      },
      defaultProps: {
        heading: '',
        embedUrl: '',
        height: '450px',
        ...styleDefaults,
        ...responsiveDefaults,
      },
      render: ({ heading, embedUrl, height, background, backgroundImage, backgroundFade, scrollFadeIn, scrollOverlap, photoMovement, textFadeUp, spacing, hideOnMobile, hideOnDesktop, puck }: any) => !embedUrl && !puck?.isEditing ? <></> : (
        <Section background={background} backgroundImage={backgroundImage} backgroundFade={backgroundFade} scrollFadeIn={scrollFadeIn} scrollOverlap={scrollOverlap} photoMovement={photoMovement} textFadeUp={textFadeUp} spacing={spacing} className={visClass(hideOnMobile, hideOnDesktop)}>
          {heading && <h2 style={{ ...headingStyle(), textAlign: 'center', marginBottom: '1.5rem' }}>{heading}</h2>}
          <div style={{ position: 'relative', width: '100%', height }}>
            {embedUrl ? (
              <iframe
                src={embedUrl}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
                loading="lazy"
                scrolling="no"
                title={heading || 'TikTok Feed'}
              />
            ) : (
              <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: C.accent, color: C.detail, textAlign: 'center', padding: '1rem' }}>
                Add a widget embed URL to show the feed.
              </div>
            )}
          </div>
        </Section>
      ),
    },

    // ---------------------------------------------------------------- Spacer
    Spacer: {
      label: 'Spacer',
      fields: {
        size: {
          type: 'select',
          label: 'Height',
          options: [
            { label: 'Small', value: '2rem' },
            { label: 'Medium', value: '4rem' },
            { label: 'Large', value: '7rem' },
            { label: 'Extra Large', value: '11rem' },
            { label: 'Gradual (for a long, soft blend)', value: '16rem' },
          ],
        },
        // A blend turns the space into a slow fade from the section above into the section below.
        // Choose the colour of each (the Background of that block). Left on None it is plain
        // space, so every page saved before this existed is unchanged.
        blendFrom: { type: 'select', label: 'Blend from (the block above)', options: BLEND_OPTIONS },
        blendTo: { type: 'select', label: 'Blend into (the block below)', options: BLEND_OPTIONS },
        ...responsiveFields,
      },
      defaultProps: { size: '4rem', blendFrom: 'none', blendTo: 'none', ...responsiveDefaults },
      render: ({ size, blendFrom, blendTo, hideOnMobile, hideOnDesktop }: any) => {
        const background = blendBackground(blendFrom, blendTo)
        // A blend overlaps each neighbour by a pixel, so a fractional screen size never leaves a hairline.
        const style: React.CSSProperties = background
          ? { height: `calc(${size} + 2px)`, margin: '-1px 0', background }
          : { height: size }
        return <div className={visClass(hideOnMobile, hideOnDesktop)} style={style} aria-hidden="true" />
      },
    },
  },
}
