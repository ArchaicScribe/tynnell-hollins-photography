// Server only: the studio's takings by month, read from Stripe.
import Stripe from 'stripe'

export type MonthRevenue = { label: string; amount: number }
export type Revenue = { months: MonthRevenue[]; problem: string | null }

const NOT_CONNECTED = 'Payments are not connected, so revenue cannot be shown.'
const FAILED = 'Could not read payments from Stripe. Reload this page to try again.'

const monthLabel = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })

// Built from the 1st: stepping back a month from the 31st skips the shorter months.
const monthStart = (now: Date, monthsAgo: number) => new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1)

/** The twelve months ending with this one, oldest first, all at zero. */
export function lastTwelveMonths(now: Date): MonthRevenue[] {
  return Array.from({ length: 12 }, (_, i) => ({ label: monthLabel(monthStart(now, 11 - i)), amount: 0 }))
}

export async function readRevenue(now: Date): Promise<Revenue> {
  const months = lastTwelveMonths(now)
  const key = process.env.STRIPE_SECRET_KEY
  if (!key || key.startsWith('placeholder')) return { months, problem: NOT_CONNECTED }

  try {
    const stripe = new Stripe(key)
    let startingAfter: string | undefined
    do {
      const page = await stripe.paymentIntents.list({
        limit: 100,
        created: { gte: Math.floor(monthStart(now, 11).getTime() / 1000) },
        expand: ['data.latest_charge'],
        ...(startingAfter ? { starting_after: startingAfter } : {}),
      })
      for (const intent of page.data) {
        if (intent.status !== 'succeeded') continue
        const month = months.find((m) => m.label === monthLabel(new Date(intent.created * 1000)))
        const charge = typeof intent.latest_charge === 'object' ? intent.latest_charge : null
        if (month) month.amount += (intent.amount_received - (charge?.amount_refunded ?? 0)) / 100
      }
      startingAfter = page.has_more ? page.data.at(-1)?.id : undefined
    } while (startingAfter)
  } catch (err) {
    console.error('[studio-manager] could not read revenue from Stripe:', err)
    return { months, problem: FAILED }
  }
  return { months, problem: null }
}
