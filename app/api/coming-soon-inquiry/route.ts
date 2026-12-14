import { Resend } from 'resend'
import { NextResponse } from 'next/server'
import { readJsonObject } from '@/app/lib/requestBody'
import { createHash } from 'crypto'
import { getPayload } from 'payload'
import config from '@payload-config'
import { isValidEmail, isValidPhone, escapeHtml, oneLine, CONTACT_MAX_LENGTHS } from '@/app/lib/validation'
import { comingSoonRatelimit, contactAckRatelimit, getClientIp, safeLimit } from '@/app/lib/ratelimit'
import { ackName } from '@/app/lib/ackWords'
import { getReplyNotice } from '@/app/lib/availability'
import { getEmailBrand } from '@/app/lib/emailBrand'
import { isAllowedOrigin } from '@/app/lib/cors'
import { verifyTurnstile } from '@/app/lib/turnstile'
import { comingSoonInquiryEmailHtml, clientAcknowledgmentEmailHtml } from '@/app/lib/emails'
import { EMAIL_FROM, RATE_LIMIT_ERROR } from '@/app/lib/constants'
import { saveInquiry, markInquiryEmailed } from '@/app/lib/inquiryRecord'

export const dynamic = 'force-dynamic'

const resend = new Resend(process.env.RESEND_API_KEY)

// The visitor's own copy. Their message has already reached her, so nothing here may fail it. If
// the time off cannot be read, nothing is sent rather than a promise of a reply she cannot keep.
async function confirmToVisitor(name: string, email: string, studio: string) {
  try {
    // Anyone can type any address, so each one only gets a few of these a day.
    const addressKey = createHash('sha256').update(email.trim().toLowerCase()).digest('hex')
    if (!(await safeLimit(contactAckRatelimit, addressKey)).success) return

    const payload = await getPayload({ config })
    const availability = await payload.findGlobal({ slug: 'availability' })
    const replyNotice = getReplyNotice(availability?.blockedRanges ?? [])
    const confirmName = ackName(name)
    const { error } = await resend.emails.send({
      from: EMAIL_FROM,
      to: email,
      replyTo: studio,
      subject: confirmName ? `Got your inquiry, ${oneLine(confirmName)}!` : 'Got your inquiry!',
      html: clientAcknowledgmentEmailHtml({
        name: escapeHtml(confirmName || 'there'),
        sessionType: '',
        oooMessage: replyNotice ? escapeHtml(replyNotice) : undefined,
        beforeLaunch: true,
      }, await getEmailBrand()),
    })
    if (error) console.error('[coming-soon-inquiry] confirmation failed:', JSON.stringify(error))
  } catch (e) {
    console.error('[coming-soon-inquiry] confirmation failed:', e)
  }
}

export async function POST(request: Request) {
  if (!isAllowedOrigin(request)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await readJsonObject<Record<string, unknown>>(request)
  if (!body) return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })
  const { name, email, phone, eventDate, message, website, turnstileToken } = body

  // Honeypot, same as /api/contact: a real visitor never sees `website`. A bot that fills every
  // field gets a fake success so it learns nothing, and no email goes out.
  if (typeof website === 'string' && website.trim().length > 0) {
    console.log('[coming-soon-inquiry] honeypot triggered, silently dropping submission')
    return NextResponse.json({ success: true })
  }

  if (!name || !email || !message) {
    return NextResponse.json({ error: 'Please fill in all required fields.' }, { status: 400 })
  }

  if (
    typeof name !== 'string' ||
    typeof email !== 'string' ||
    typeof message !== 'string' ||
    (phone !== undefined && typeof phone !== 'string') ||
    (eventDate !== undefined && typeof eventDate !== 'string')
  ) {
    return NextResponse.json({ error: 'Invalid field types' }, { status: 400 })
  }

  if (name.length > 100) {
    return NextResponse.json({ error: 'Name is too long.' }, { status: 400 })
  }
  if (message.length > 1000) {
    return NextResponse.json({ error: 'Message is too long (max 1000 characters).' }, { status: 400 })
  }

  if (!isValidEmail(email)) {
    return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 })
  }

  // isValidPhone only counts digits, so the length is checked too. 30 is what the form's phone
  // box accepts (more than the contact route's 20), so nothing typed there is refused.
  if (phone && (phone.length > 30 || !isValidPhone(phone))) {
    return NextResponse.json({ error: 'Please enter a valid phone number.' }, { status: 400 })
  }

  // The date box sends YYYY-MM-DD.
  if (eventDate && eventDate.length > CONTACT_MAX_LENGTHS.date) {
    return NextResponse.json({ error: 'Please enter a valid event date.' }, { status: 400 })
  }

  // Counted only once the fields are right, so a visitor's own typos do not use up their limit.
  // Still ahead of the bot check, so that cannot be hammered.
  const { success } = await safeLimit(comingSoonRatelimit, getClientIp(request))
  if (!success) {
    return NextResponse.json({ error: RATE_LIMIT_ERROR }, { status: 429 })
  }

  // Cloudflare Turnstile (TYN-357): lets everything through until its keys are set.
  if (!(await verifyTurnstile(turnstileToken, getClientIp(request)))) {
    return NextResponse.json({ error: 'Verification failed. Please try again.' }, { status: 400 })
  }

  // Saved before the email, so it is kept even if the email fails.
  const copy = await saveInquiry({ name, email, phone, form: 'Front page', answers: { 'Event date': eventDate }, message })

  const safeName      = escapeHtml(name)
  const safeEmail     = escapeHtml(email)
  const safePhone     = phone ? escapeHtml(phone) : undefined
  const safeEventDate = eventDate ? escapeHtml(eventDate) : undefined
  const safeMessage   = escapeHtml(message)

  try {
    const contactTo = process.env.CONTACT_TO_EMAIL
    if (!contactTo) {
      console.error('[coming-soon-inquiry] CONTACT_TO_EMAIL env var is not set')
      return NextResponse.json({ error: 'Failed to send message. Please try again.' }, { status: 500 })
    }

    const { error } = await resend.emails.send({
      from: EMAIL_FROM,
      to: contactTo,
      replyTo: email,
      subject: `Pre-Launch Inquiry from ${oneLine(name)}`,
      html: comingSoonInquiryEmailHtml({ name: safeName, email: safeEmail, phone: safePhone, eventDate: safeEventDate, message: safeMessage }),
    })

    if (error) {
      console.error('[coming-soon-inquiry] email failed:', JSON.stringify(error))
      return NextResponse.json({ error: 'Failed to send message. Please try again.' }, { status: 500 })
    }

    await markInquiryEmailed(copy)
    await confirmToVisitor(name, email, contactTo)
    console.log('[coming-soon-inquiry] inquiry sent')
    return NextResponse.json({ success: true })
  } catch (e) {
    console.error('[coming-soon-inquiry] unexpected error:', e)
    return NextResponse.json({ error: 'Failed to send message. Please try again.' }, { status: 500 })
  }
}
