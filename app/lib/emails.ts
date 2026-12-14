/**
 * Email HTML templates for transactional emails sent via Resend.
 *
 * All values passed in must already be HTML-escaped by the caller.
 * Templates use inline styles for maximum email client compatibility.
 * Colours and type follow the website's look. Most mail programs have neither of its fonts,
 * so each stack ends in one every device has.
 */

import { CONTACT_EMAIL, SITE_URL } from './constants'
import { escapeHtml } from './validation'
import { INVITE_PASSWORD_DAYS } from './passwordRules'

// What the emails clients receive say about the business. They come from Site Settings (see
// app/lib/emailBrand.ts, which also makes them safe to put in HTML); every value here is
// already HTML-escaped. An empty location or Instagram link leaves that line out.
export interface EmailBrand {
  name: string
  location: string
  email: string
  instagramUrl: string
  instagramHandle: string
}

// Used when an email is built without a brand. Mirrors the website's own defaults
// (DEFAULT_SITE_CONFIG in app/lib/siteConfig.ts, which a test ties this to); it is written out
// here because siteConfig reads the database and this file must stay free of that.
export const DEFAULT_EMAIL_BRAND: EmailBrand = {
  name: 'Tynnell Hollins Photography',
  location: 'Based in New Mexico | Travel Worldwide',
  email: CONTACT_EMAIL,
  instagramUrl: 'https://instagram.com/tynnellhollinsphotography',
  instagramHandle: '@tynnellhollinsphotography',
}
const OLIVE = '#6F6950'
const OLIVE_DEEP = '#5F5A44'
const INK = '#242424'
const BODY_BG = '#E4E2D8'
const CARD_BG = '#F4F2EA'
const BORDER = '#D4D1C4'
const SERIF = "'Cormorant Garamond',Georgia,serif"
const SANS = 'Barlow,Helvetica,Arial,sans-serif'

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

function emailWrapper(content: string, brand: EmailBrand = DEFAULT_EMAIL_BRAND): string {
  const instagram = brand.instagramUrl
    ? `<a href="${brand.instagramUrl}" style="font-family:${SANS};font-size:11px;color:${OLIVE_DEEP};text-decoration:none;letter-spacing:1px;">${brand.instagramHandle}</a>
              &nbsp;&nbsp;|&nbsp;&nbsp;`
    : ''
  return `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background:${BODY_BG};font-family:${SERIF};">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:${BODY_BG};padding:40px 16px;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:${CARD_BG};border:1px solid ${BORDER};">

        <!-- Header -->
        <tr>
          <td style="padding:36px 32px 28px;border-bottom:1px solid ${BORDER};text-align:center;">
            <p style="margin:0;font-family:${SERIF};font-size:26px;font-weight:400;letter-spacing:1px;color:${OLIVE};">
              ${brand.name}
            </p>
            ${brand.location ? `<p style="margin:6px 0 0;font-family:${SANS};font-size:11px;letter-spacing:3px;text-transform:uppercase;color:${OLIVE_DEEP};">
              ${brand.location}
            </p>` : ''}
          </td>
        </tr>

        <!-- Body -->
        <tr>
          <td style="padding:36px 32px;">
            ${content}
          </td>
        </tr>

        <!-- Footer -->
        <tr>
          <td style="padding:24px 32px 32px;border-top:1px solid ${BORDER};text-align:center;">
            <p style="margin:0 0 10px;font-family:${SANS};font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${OLIVE_DEEP};">
              Questions? Reply to this email, or write to
            </p>
            <p style="margin:0 0 12px;">
              <a href="mailto:${brand.email}" style="font-family:${SANS};font-size:11px;color:${INK};text-decoration:none;letter-spacing:0.5px;">${brand.email}</a>
            </p>
            <p style="margin:0;color:${OLIVE_DEEP};">
              ${instagram}
              <a href="${SITE_URL}" style="font-family:${SANS};font-size:11px;color:${OLIVE_DEEP};text-decoration:none;letter-spacing:1px;">tynnellhollinsphotography.com</a>
            </p>
          </td>
        </tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`
}

function internalWrapper(content: string): string {
  return `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;color:#333;padding:24px;">${content}</div>`
}

// A date field arrives as "2026-06-14". Written in words; anything else is left as it was typed.
function dateInWords(value: string): string {
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : null
  if (!date || Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' })
}

// Text a visitor typed (a message, a link pasted into "how did you hear") can hold one very long
// unbroken string. Without this it pushes the email wider than a phone screen.
const WRAP_LONG = 'word-wrap:break-word;overflow-wrap:anywhere;word-break:break-word;'

function tableRow(label: string, value: string): string {
  return `
    <tr>
      <td style="padding:10px 0;font-family:${SANS};font-size:11px;letter-spacing:1px;text-transform:uppercase;color:${OLIVE_DEEP};width:140px;vertical-align:top;">${label}</td>
      <td style="padding:10px 0 10px 16px;font-family:${SERIF};font-size:14px;color:${INK};vertical-align:top;${WRAP_LONG}">${value}</td>
    </tr>`
}

function table(rows: string): string {
  return `<table style="width:100%;border-collapse:collapse;border-top:1px solid ${BORDER};margin-bottom:8px;">${rows}</table>`
}

function eyebrow(text: string): string {
  return `<p style="margin:0 0 12px;font-family:${SANS};font-size:11px;letter-spacing:3px;text-transform:uppercase;color:${OLIVE_DEEP};">${text}</p>`
}

function heading(text: string): string {
  return `<h2 style="margin:0 0 24px;font-family:${SERIF};font-size:32px;font-weight:400;color:${OLIVE};line-height:1.25;">${text}</h2>`
}

function body(text: string): string {
  return `<p style="margin:0 0 16px;font-family:${SERIF};font-size:18px;line-height:1.65;color:${INK};">${text}</p>`
}

function divider(): string {
  return `<hr style="border:none;border-top:1px solid ${BORDER};margin:28px 0;" />`
}

function ctaButton(href: string, label: string): string {
  return `
    <table cellpadding="0" cellspacing="0" style="margin:8px 0 24px;">
      <tr>
        <td style="border-radius:4px;background:${OLIVE};">
          <a href="${href}" style="display:inline-block;padding:14px 32px;font-family:${SANS};font-size:12px;letter-spacing:1px;text-transform:uppercase;color:${CARD_BG};text-decoration:none;">${label}</a>
        </td>
      </tr>
    </table>`
}

function signature(brand: EmailBrand = DEFAULT_EMAIL_BRAND): string {
  return `
    <p style="margin:28px 0 0;font-family:${SERIF};font-size:18px;line-height:1.65;color:${INK};">
      Talk soon,<br />
      <strong style="color:${INK};">Tynnell Hollins</strong><br />
      <span style="font-family:${SANS};font-size:11px;letter-spacing:1px;color:${OLIVE_DEEP};">${brand.name}</span>
    </p>`
}

// ---------------------------------------------------------------------------
// Contact form inquiry notification (sent to Tynnell)
// ---------------------------------------------------------------------------

export interface InquiryEmailFields {
  name: string
  email: string
  phone?: string
  contactPreference?: string
  sessionType: string
  partnerName?: string
  date?: string
  location?: string
  howHeard?: string
  message: string
}

export function inquiryEmailHtml(f: InquiryEmailFields): string {
  const optionalRows = [
    f.location ? tableRow('Location', f.location) : '',
    f.howHeard ? tableRow('How They Found You', f.howHeard) : '',
  ].join('')

  return internalWrapper(`
    <h2 style="margin:0 0 16px;font-size:20px;">New Session Inquiry</h2>
    ${table([
      tableRow('Name', f.name),
      tableRow('Email', `<a href="mailto:${f.email}" style="color:#333;">${f.email}</a>`),
      f.phone ? tableRow('Phone', f.phone) : '',
      f.contactPreference ? tableRow('Preferred Contact', f.contactPreference) : '',
      tableRow('Session Type', f.sessionType),
      f.partnerName ? tableRow("Partner's Name", f.partnerName) : '',
      f.date ? tableRow('Desired Date', dateInWords(f.date)) : '',
      optionalRows,
    ].join(''))}
    <h3 style="margin:20px 0 8px;font-size:15px;">Message</h3>
    <p style="margin:0;white-space:pre-wrap;${WRAP_LONG}background:#f9f9f9;padding:16px;border-left:3px solid #ddd;font-size:14px;line-height:1.7;color:#444;">${f.message}</p>
    <p style="margin:20px 0 0;font-size:13px;color:#888;">Reply directly to this email to respond to ${f.name}.</p>
  `)
}

// ---------------------------------------------------------------------------
// Contact form acknowledgment (sent to the client on form submission)
// ---------------------------------------------------------------------------

export interface ClientAcknowledgmentEmailFields {
  name: string
  sessionType: string
  date?: string
  oooMessage?: string
  /** Before launch the portfolio and services pages are closed to visitors, so no links to them. */
  beforeLaunch?: boolean
  /** There is nothing on the services page yet. */
  noServices?: boolean
}

export function clientAcknowledgmentEmailHtml(f: ClientAcknowledgmentEmailFields, brand: EmailBrand = DEFAULT_EMAIL_BRAND): string {
  const responseNote = f.oooMessage
    ? body(f.oooMessage)
    : body("I'll be in touch within 48 hours to confirm availability and talk through all the details.")

  // "Other" is a choice on the form, not a kind of session.
  const type = f.sessionType === 'Other' ? '' : f.sessionType
  const session = type ? `${/^[aeiou]/i.test(type) ? 'an' : 'a'} <strong>${type}</strong> session` : 'a session'
  const when = f.date ? ` on <strong>${dateInWords(f.date)}</strong>` : ''

  return emailWrapper(`
    ${eyebrow('Inquiry received')}
    ${heading('Thank you for reaching out.')}
    ${body(`Hi ${f.name}, I&rsquo;m so glad you connected with me about ${session}${when}.`)}
    ${responseNote}
    ${f.beforeLaunch ? '' : body(`In the meantime, feel free to <a href='${SITE_URL}/portfolio' style='color:${INK};'>browse my portfolio</a>${f.noServices ? '' : ` or <a href='${SITE_URL}/services' style='color:${INK};'>review my services</a>`}.`)}
    ${divider()}
    ${signature(brand)}
  `, brand)
}

// ---------------------------------------------------------------------------
// Admin user invitation (sent to a newly invited Payload admin user)
// ---------------------------------------------------------------------------

export interface AdminInviteEmailFields {
  name: string
  email: string
  tempPassword: string
  loginUrl: string
}

export function adminInviteEmailHtml(f: AdminInviteEmailFields): string {
  return internalWrapper(`
    <h2 style="margin:0 0 16px;font-size:20px;">You've been invited to the studio dashboard</h2>
    <p style="margin:0 0 16px;font-size:14px;line-height:1.7;color:#444;">Hi ${f.name}, a studio account has been created for you on the Tynnell Hollins Photography dashboard.</p>
    ${table([
      tableRow('Login URL', `<a href="${f.loginUrl}" style="color:#333;">${f.loginUrl}</a>`),
      tableRow('Email', f.email),
      tableRow('Temporary password', `<code style="background:#f2f2f2;padding:2px 6px;border-radius:3px;">${f.tempPassword}</code>`),
    ].join(''))}
    <p style="margin:20px 0 0;font-size:13px;color:#888;">You'll be asked to set your own password the first time you sign in. The temporary password works for ${INVITE_PASSWORD_DAYS} days; after that, choose "Forgot password" on the sign-in page.</p>
  `)
}

// ---------------------------------------------------------------------------
// "Forgot password" for a studio account
// ---------------------------------------------------------------------------

export function passwordResetEmailHtml(resetUrl: string): string {
  return emailWrapper(`
    ${eyebrow('Studio sign-in')}
    ${heading('Choose a new password.')}
    ${body('A password reset was requested for your studio account. Use the button below to choose a new one.')}
    ${ctaButton(resetUrl, 'Choose a new password')}
    ${body('The link works for one hour. If you did not ask for this, you can ignore this email and your password stays the same.')}
    ${body(`If the button does not open, paste this into your browser:<br /><a href="${resetUrl}" style="color:${INK};word-break:break-all;">${resetUrl}</a>`)}
  `)
}

// ---------------------------------------------------------------------------
// Coming-soon inquiry notification (sent to Tynnell during soft launch)
// ---------------------------------------------------------------------------

export interface ComingSoonInquiryFields {
  name: string
  email: string
  phone?: string
  eventDate?: string
  message: string
}

export function comingSoonInquiryEmailHtml(f: ComingSoonInquiryFields): string {
  const optionalRows = [
    f.phone ? tableRow('Phone', f.phone) : '',
    f.eventDate ? tableRow('Event Date', dateInWords(f.eventDate)) : '',
  ].join('')
  return internalWrapper(`
    <h2 style="margin:0 0 16px;font-size:20px;">Pre-Launch Inquiry</h2>
    <p style="margin:0 0 16px;font-size:13px;color:#888;">Someone reached out via the coming-soon page.</p>
    ${table([
      tableRow('Name', f.name),
      tableRow('Email', `<a href="mailto:${f.email}" style="color:#333;">${f.email}</a>`),
      optionalRows,
    ].join(''))}
    <h3 style="margin:20px 0 8px;font-size:15px;">Message</h3>
    <p style="margin:0;white-space:pre-wrap;${WRAP_LONG}background:#f9f9f9;padding:16px;border-left:3px solid #ddd;font-size:14px;line-height:1.7;color:#444;">${f.message}</p>
    <p style="margin:20px 0 0;font-size:13px;color:#888;">Reply directly to this email to respond to ${f.name}.</p>
  `)
}

// ---------------------------------------------------------------------------
// OOO return notification (sent to Tynnell on her first day back)
// ---------------------------------------------------------------------------

export interface OooReturnNotificationFields {
  internalLabel: string
  returnDate: string
}

export function oooReturnNotificationEmailHtml(f: OooReturnNotificationFields): string {
  return internalWrapper(`
    <h2 style="margin:0 0 16px;font-size:20px;">Welcome back</h2>
    <p>Your time off, <strong>${f.internalLabel}</strong>, has ended. As of <strong>${f.returnDate}</strong>, the website no longer shows you as away.</p>
    <p>Everything sent through your website while you were away is listed under Inquiries in the studio. Please reply to anyone who is waiting.</p>
    <p style="margin-top:20px;">
      <a href="${SITE_URL}/studio-manager/inquiries" style="color:#333;">See your inquiries &rarr;</a>
    </p>
  `)
}

// ---------------------------------------------------------------------------
// Booking deposit notification (sent to Tynnell after Stripe payment)
// ---------------------------------------------------------------------------

export interface BookingConfirmEmailFields {
  clientName: string
  clientEmail: string
  packageName: string
  amountPaid: string
  sessionDate?: string
}

export function bookingConfirmEmailHtml(f: BookingConfirmEmailFields): string {
  const rows = [
    tableRow('Client', f.clientName),
    tableRow('Email', `<a href="mailto:${f.clientEmail}" style="color:#333;">${f.clientEmail}</a>`),
    tableRow('Package', f.packageName),
    tableRow('Deposit Paid', f.amountPaid),
    ...(f.sessionDate ? [tableRow('Requested Date', f.sessionDate)] : []),
  ]
  return internalWrapper(`
    <h2 style="margin:0 0 16px;font-size:20px;">New Booking Deposit Received</h2>
    ${table(rows.join(''))}
    <p style="margin:20px 0 0;font-size:14px;color:#555;">Reach out to ${f.clientName} to confirm the date and next steps.</p>
  `)
}

// ---------------------------------------------------------------------------
// Booking deposit receipt (sent to the client after Stripe payment)
// ---------------------------------------------------------------------------

export interface ClientReceiptEmailFields {
  clientName: string
  packageName: string
  amountPaid: string
  sessionDate?: string
  oooMessage?: string
}

export function clientReceiptEmailHtml(f: ClientReceiptEmailFields, brand: EmailBrand = DEFAULT_EMAIL_BRAND): string {
  const dateNote = f.sessionDate
    ? body(`Your requested date is <strong>${f.sessionDate}</strong>.`)
    : ''

  const followUpNote = f.oooMessage
    ? body(f.oooMessage)
    : body("I'll be reaching out shortly to confirm all the details and start planning your session together.")

  return emailWrapper(`
    ${eyebrow("You're officially booked")}
    ${heading("Your date is held.")}
    ${body(`Hi ${f.clientName}, your <strong>${f.amountPaid}</strong> deposit for <strong>${f.packageName}</strong> has been received. I&rsquo;m so excited to work with you.`)}
    ${dateNote}
    ${followUpNote}
    ${divider()}
    ${signature(brand)}
  `, brand)
}

// ---------------------------------------------------------------------------
// Gallery sharing + expiry reminder (sent to a client, TYN-324)
//
// Both emails are CMS-editable (Settings > Email Templates) - the heading
// and body text below have already been interpolated (variables substituted
// and HTML-escaped) by app/lib/templateInterpolation.ts before reaching this
// function. This one function renders both, since they share an identical
// visual shape (branded wrapper + heading + body + CTA button + signature).
// ---------------------------------------------------------------------------

export interface TemplatedCtaEmailFields {
  eyebrowText: string
  headingHtml: string
  bodyHtml: string
  ctaHref: string
  ctaLabel: string
}

export function templatedCtaEmailHtml(f: TemplatedCtaEmailFields, brand: EmailBrand = DEFAULT_EMAIL_BRAND): string {
  return emailWrapper(`
    ${eyebrow(f.eyebrowText)}
    ${heading(f.headingHtml)}
    ${body(f.bodyHtml)}
    ${ctaButton(escapeHtml(f.ctaHref), escapeHtml(f.ctaLabel))}
    ${divider()}
    ${signature(brand)}
  `, brand)
}

// ---------------------------------------------------------------------------
// Freebie delivery (sent to someone who signed up through an Email Signup
// block set to Freebie). Title, name and URL must already be escaped; the URL
// comes from Site Settings, never from the visitor's request.
// ---------------------------------------------------------------------------

export interface FreebieEmailFields {
  firstName: string
  title: string
  url: string
}

export function freebieEmailHtml(f: FreebieEmailFields, brand: EmailBrand = DEFAULT_EMAIL_BRAND): string {
  const greeting = f.firstName ? `Hi ${f.firstName}, thank you` : 'Thank you'
  return emailWrapper(`
    ${eyebrow('Your free guide')}
    ${heading(f.title)}
    ${body(`${greeting} for signing up. Your copy is ready whenever you are.`)}
    ${ctaButton(f.url, 'Download the guide')}
    ${body("Every so often I&rsquo;ll send a note with new work and tips, and every one of those has a one-click unsubscribe link.")}
    ${body("Didn&rsquo;t sign up for this? Just reply to this email and I&rsquo;ll take your address off the list.")}
    ${divider()}
    ${signature(brand)}
  `, brand)
}

// ---------------------------------------------------------------------------
// Client favorites (TYN-13): sent to Tynnell when a client presses "Send to
// Tynnell" in their gallery. Every string must already be escaped. `added`
// and `removed` are only passed on a repeat send, and say what changed since
// the last one.
// ---------------------------------------------------------------------------

export interface FavoritesEmailPhoto {
  filename: string
  thumbUrl: string | null
}

export interface FavoritesEmailFields {
  galleryTitle: string
  clientName: string
  clientEmail: string
  photos: FavoritesEmailPhoto[]
  added?: string[]
  removed?: string[]
  editorUrl: string
}

export function favoritesEmailHtml(f: FavoritesEmailFields): string {
  const isUpdate = f.added !== undefined || f.removed !== undefined
  const count = `${f.photos.length} ${f.photos.length === 1 ? 'photo' : 'photos'}`
  const thumbs = f.photos
    .map(p => `
      <div style="display:inline-block;vertical-align:top;width:132px;margin:0 8px 12px 0;">
        ${p.thumbUrl ? `<img src="${p.thumbUrl}" alt="" width="132" style="display:block;width:132px;height:auto;border:1px solid #ddd;" />` : ''}
        <p style="margin:4px 0 0;font-size:11px;color:#666;word-break:break-all;">${p.filename}</p>
      </div>`)
    .join('')
  const changeList = (label: string, names: string[] | undefined) =>
    names?.length
      ? `<p style="margin:0 0 8px;font-size:13px;color:#444;"><strong>${label}:</strong> ${names.join(', ')}</p>`
      : ''
  return internalWrapper(`
    <h2 style="margin:0 0 16px;font-size:20px;">${isUpdate ? 'Updated favorites' : 'New favorites'}: ${f.galleryTitle}</h2>
    <p style="margin:0 0 16px;font-size:14px;color:#444;">${f.clientName} (<a href="mailto:${f.clientEmail}" style="color:#333;">${f.clientEmail}</a>) chose ${count}.</p>
    ${changeList('Added since last time', f.added)}
    ${changeList('Removed since last time', f.removed)}
    <div style="margin:16px 0;">${thumbs}</div>
    <h3 style="margin:20px 0 8px;font-size:15px;">File names</h3>
    <p style="margin:0;background:#f9f9f9;padding:16px;border-left:3px solid #ddd;font-size:13px;line-height:1.7;color:#444;">${f.photos.map(p => p.filename).join(', ')}</p>
    <p style="margin:20px 0 0;font-size:14px;"><a href="${f.editorUrl}" style="color:#333;">Open this list in the gallery editor</a></p>
    <p style="margin:12px 0 0;font-size:13px;color:#888;">Reply directly to this email to respond to ${f.clientName}.</p>
  `)
}
