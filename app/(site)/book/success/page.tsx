import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import Stripe from 'stripe'
import { requireEnv } from '@/app/lib/env'
import styles from './page.module.css'

export const metadata: Metadata = {
  title: 'Booking Confirmed',
  robots: { index: false },
}

// What Stripe says about the checkout this visitor came back from. Anyone can type this
// page's address, so nothing is called received until Stripe says it was paid.
async function paymentState(sessionId: string): Promise<'paid' | 'confirming' | 'none'> {
  // A real checkout id is "cs_live_" or "cs_test_" and some letters and numbers. Anything else is
  // not asked about: Stripe's answer to a malformed id would read as "could not check" below, and
  // each address typed here would spend a call from the allowance the booking checkout uses.
  if (!/^cs_(live|test)_[A-Za-z0-9_]{1,200}$/.test(sessionId)) return 'none'
  try {
    const stripe = new Stripe(requireEnv('STRIPE_SECRET_KEY'))
    const session = await stripe.checkout.sessions.retrieve(sessionId)
    if (session.status !== 'complete') return 'none'
    return session.payment_status === 'paid' ? 'paid' : 'confirming'
  } catch (err) {
    if ((err as { code?: string }).code === 'resource_missing') return 'none'
    // Stripe could not be asked. Someone who did pay must not be turned away.
    console.error('[book/success] could not check the payment:', err)
    return 'confirming'
  }
}

const WORDS = {
  paid: {
    eyebrow: "You're on the calendar",
    heading: 'Deposit Received.',
    body: [
      "Your date is officially held. Check your inbox for a confirmation email; I'll be in touch shortly to finalize the details and start planning your session.",
      "Can't wait to work with you.",
    ],
  },
  confirming: {
    eyebrow: 'Thank you',
    heading: 'Confirming Your Payment.',
    body: [
      "Your payment is still being confirmed, which can take a little while. You'll receive a confirmation email once it has gone through.",
      "If it hasn't arrived in a few days, please send me a message and I'll check on it for you.",
    ],
  },
}

export default async function BookSuccessPage({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const { session_id: sessionId } = await searchParams
  const state = typeof sessionId === 'string' && sessionId ? await paymentState(sessionId) : 'none'
  if (state === 'none') redirect('/book')
  const words = WORDS[state]

  return (
    <main className={styles.page}>
      <div className={styles.content}>
        <p className={styles.eyebrow}>{words.eyebrow}</p>
        <h1 className={styles.heading}>{words.heading}</h1>
        {words.body.map((paragraph) => (
          <p key={paragraph} className={styles.body}>{paragraph}</p>
        ))}
        <div className={styles.actions}>
          <Link href="/" className={styles.homeBtn}>Back to Home</Link>
          <Link href="/contact" className={styles.contactLink}>Send a message</Link>
        </div>
      </div>
    </main>
  )
}
