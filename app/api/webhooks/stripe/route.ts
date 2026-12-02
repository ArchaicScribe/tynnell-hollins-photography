import Stripe from 'stripe'
import { Resend } from 'resend'
import { NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'
import { escapeHtml, isValidEmail } from '@/app/lib/validation'
import { bookingConfirmEmailHtml, clientReceiptEmailHtml } from '@/app/lib/emails'
import { getEmailBrand } from '@/app/lib/emailBrand'
import { EMAIL_FROM } from '@/app/lib/constants'
import { getActiveOoo } from '@/app/lib/availability'
import { requireEnv } from '@/app/lib/env'

export const dynamic = 'force-dynamic'

const stripe = new Stripe(requireEnv('STRIPE_SECRET_KEY'))
const resend = new Resend(process.env.RESEND_API_KEY)

const PAID_EVENTS: string[] = ['checkout.session.completed', 'checkout.session.async_payment_succeeded']

// "$500", or "$125.50" when there are cents.
const formatPaid = (cents: number) =>
  (cents / 100).toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 ? 2 : 0 })

// Stripe requires the raw request body for signature verification -
// disable Next.js body parsing by reading text directly.
export async function POST(request: Request) {

  const body = await request.text()
  const signature = request.headers.get('stripe-signature')

  if (!signature) {
    return NextResponse.json({ error: 'Missing stripe-signature header' }, { status: 400 })
  }

  let event: Stripe.Event

  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      requireEnv('STRIPE_WEBHOOK_SECRET')
    )
  } catch (err) {
    console.error('[stripe-webhook] Signature verification failed:', err)
    return NextResponse.json({ error: 'Webhook signature verification failed' }, { status: 400 })
  }

  if (PAID_EVENTS.includes(event.type)) {
    const session = event.data.object as Stripe.Checkout.Session

    // Only send confirmation emails when payment actually succeeded.
    // checkout.session.completed fires even for free/unpaid sessions, and for
    // delayed methods (a bank payment) before the money has arrived.
    if (session.payment_status !== 'paid') {
      return NextResponse.json({ received: true })
    }

    // Subjects are plain text, so they take the words as typed (on one line). The
    // message bodies are HTML and take the escaped ones.
    const oneLine = (value: string) => value.replace(/[\r\n]+/g, ' ')
    const plainName    = oneLine(session.metadata?.clientName ?? 'Client')
    const plainPackage = oneLine(session.metadata?.packageName ?? 'Session')
    const rawClientEmail = session.metadata?.clientEmail ?? session.customer_email ?? ''
    const clientName  = escapeHtml(plainName)
    const clientEmail = escapeHtml(rawClientEmail)
    const packageName = escapeHtml(plainPackage)
    const amountPaid  = session.amount_total ? formatPaid(session.amount_total) : ''
    const rawDate     = session.metadata?.sessionDate
    // A bare date is midnight UTC; formatting it elsewhere would show the day before.
    const sessionDate = rawDate
      ? new Date(rawDate).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
      : undefined

    // Check OOO status - non-fatal if unavailable
    let oooMessage: string | undefined
    try {
      const payload = await getPayload({ config })
      const availability = await payload.findGlobal({ slug: 'availability' })
      if (Array.isArray(availability?.blockedRanges)) {
        const ooo = getActiveOoo(availability.blockedRanges)
        oooMessage = ooo?.message ? escapeHtml(ooo.message) : undefined
      }
    } catch (err) {
      // Non-fatal: send the standard receipt.
      console.error('[stripe-webhook] could not read availability:', err)
    }

    // Email to Tynnell.
    // The Resend SDK returns { data, error } and does NOT throw on API failures,
    // so we must inspect .error explicitly or a failed send is silently lost.
    // The idempotency key makes a repeat of this event harmless.
    const notifyResult = await resend.emails.send(
      {
        from: EMAIL_FROM,
        to: process.env.CONTACT_TO_EMAIL!,
        subject: `New Booking Deposit: ${plainPackage} - ${plainName}`,
        html: bookingConfirmEmailHtml({ clientName, clientEmail, packageName, amountPaid, sessionDate }),
      },
      { idempotencyKey: `booking-notify/${session.id}` },
    )
    if (notifyResult.error) {
      console.error('[stripe-webhook] booking notification email failed:', JSON.stringify(notifyResult.error))
    }

    // Confirmation email to client
    if (rawClientEmail && isValidEmail(rawClientEmail)) {
      const receiptResult = await resend.emails.send(
        {
          from: EMAIL_FROM,
          to: rawClientEmail,
          replyTo: process.env.CONTACT_TO_EMAIL,
          subject: `Your deposit is confirmed - ${plainPackage}`,
          html: clientReceiptEmailHtml({ clientName, packageName, amountPaid, sessionDate, oooMessage }, await getEmailBrand()),
        },
        { idempotencyKey: `booking-receipt/${session.id}` },
      )
      if (receiptResult.error) {
        console.error('[stripe-webhook] client receipt email failed:', JSON.stringify(receiptResult.error))
      }
    }

    // The booking is stored nowhere else, so if Tynnell was not told, fail the
    // request: Stripe then sends the event again over the next few days.
    if (notifyResult.error) {
      return NextResponse.json({ error: 'Booking notification not sent' }, { status: 500 })
    }
  }

  return NextResponse.json({ received: true })
}
