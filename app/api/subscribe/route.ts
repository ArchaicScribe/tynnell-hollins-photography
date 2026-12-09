import { createHash } from 'node:crypto'
import { Resend } from 'resend'
import { NextResponse } from 'next/server'
import { readJsonObject } from '@/app/lib/requestBody'
import { getPayload } from 'payload'
import config from '@payload-config'
import { isValidEmail, escapeHtml } from '@/app/lib/validation'
import { subscribeRatelimit, freebieRecipientRatelimit, getClientIp, safeLimit, strictLimit } from '@/app/lib/ratelimit'
import { isAllowedOrigin } from '@/app/lib/cors'
import { verifyTurnstile } from '@/app/lib/turnstile'
import { isSafeLink } from '@/app/lib/safeLink'
import { freebieEmailHtml } from '@/app/lib/emails'
import { getEmailBrand } from '@/app/lib/emailBrand'
import { EMAIL_FROM, CONTACT_EMAIL, RATE_LIMIT_ERROR, SITE_URL } from '@/app/lib/constants'

// Email signup (Rising Roots gap 5): the Email Signup builder block posts
// here. Subscribers go into Resend contacts (optionally a segment, via
// RESEND_SEGMENT_ID). A "freebie" signup is also emailed the freebie link set
// in Site Settings.
//
// The freebie link is read from the SiteConfig global only. Taking it from
// the request would let anyone make this site email any link to any address.
export const dynamic = 'force-dynamic'

const resend = new Resend(process.env.RESEND_API_KEY)

const FIRST_NAME_MAX = 100
// A name, not a sentence: letters in any language, accents, spaces,
// apostrophes and hyphens. No digits, dots, slashes or @, so the name cannot
// carry a link or a message into an email sent from Tynnell's domain.
const NAME_PATTERN = /^[\p{L}\p{M}' -]{1,50}$/u
const FAILED = 'Something went wrong. Please try again.'

// Resend has no dedicated "already exists" code; it answers 409, or a
// validation error saying so.
function isAlreadySubscribed(error: { statusCode?: number | null; message?: string }): boolean {
  return error.statusCode === 409 || /already exist/i.test(error.message ?? '')
}

// One freebie per address per day, however many IPs ask, keyed on a hash of
// the lower-cased address. If the limit cannot be checked (Redis down or slow)
// nothing is sent: a missed freebie beats an open door to flooding someone's inbox.
const freebieKey = (email: string) => createHash('sha256').update(email.trim().toLowerCase()).digest('hex')

async function sendFreebie(to: string, firstName: string): Promise<boolean> {
  let title = ''
  let link = ''
  try {
    const payload = await getPayload({ config })
    const site = await payload.findGlobal({ slug: 'site-config' })
    title = (site.freebieTitle ?? '').trim()
    link = (site.freebieUrl ?? '').trim()
  } catch (e) {
    console.error('[subscribe] could not read the freebie settings:', e)
    return false
  }
  if (!link || !isSafeLink(link)) return false
  const key = freebieKey(to)
  if (!(await strictLimit(freebieRecipientRatelimit, key)).success) return false

  const url = link.startsWith('/') ? `${SITE_URL}${link}` : link
  const subject = title ? `Your free guide: ${title}` : 'Your free guide'
  const result = await resend.emails.send({
    from: EMAIL_FROM,
    to,
    replyTo: CONTACT_EMAIL,
    subject,
    html: freebieEmailHtml({
      firstName: escapeHtml(firstName),
      title: escapeHtml(title || 'Your free guide'),
      url: escapeHtml(url),
    }, await getEmailBrand()),
  })
  if (result.error) {
    console.error('[subscribe] freebie email failed:', JSON.stringify(result.error))
    // Nothing arrived, so today's one-a-day allowance is given back.
    try {
      await freebieRecipientRatelimit.resetUsedTokens(key)
    } catch (e) {
      console.error('[subscribe] could not reset the limit:', e)
    }
    return false
  }
  return true
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await readJsonObject<Record<string, unknown>>(request)
  if (!body) return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  const { email, firstName, kind, website, turnstileToken } = body

  // Honeypot, same as the contact form: a fake success teaches a bot nothing.
  if (typeof website === 'string' && website.trim()) {
    return NextResponse.json({ success: true, freebieSent: false })
  }

  const { success } = await safeLimit(subscribeRatelimit, getClientIp(request))
  if (!success) {
    return NextResponse.json({ error: RATE_LIMIT_ERROR }, { status: 429 })
  }

  if (!isValidEmail(email)) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 })
  }
  const rawName = typeof firstName === 'string' ? firstName.trim() : ''
  if (rawName.length > FIRST_NAME_MAX) {
    return NextResponse.json({ error: 'That name is too long.' }, { status: 400 })
  }
  // Not name-like: still sign them up, just without the name.
  const name = NAME_PATTERN.test(rawName) ? rawName : ''

  if (!(await verifyTurnstile(turnstileToken, getClientIp(request)))) {
    return NextResponse.json({ error: 'Verification failed. Please try again.' }, { status: 400 })
  }

  try {
    const segment = process.env.RESEND_SEGMENT_ID
    const { error } = await resend.contacts.create({
      email,
      ...(name ? { firstName: name } : {}),
      // No `unsubscribed: false`: a new contact is subscribed by default, and
      // sending it could switch someone who opted out back on.
      ...(segment ? { segments: [{ id: segment }] } : {}),
    })
    if (error && !isAlreadySubscribed(error)) {
      console.error('[subscribe] adding contact failed:', JSON.stringify(error))
      return NextResponse.json({ error: FAILED }, { status: 500 })
    }

    const freebieSent = kind === 'freebie' ? await sendFreebie(email, name) : false
    return NextResponse.json({ success: true, freebieSent })
  } catch (e) {
    console.error('[subscribe] unexpected error:', e)
    return NextResponse.json({ error: FAILED }, { status: 500 })
  }
}
