import { NextResponse } from 'next/server'
import { readJsonObject } from '@/app/lib/requestBody'
import { requireAdminUser } from '@/app/lib/builderAuth'

// Persist Email Templates (TYN-324). Admin-only. No public page reads this,
// so no revalidation is needed - it only affects emails sent going forward.
export const dynamic = 'force-dynamic'

const FIELDS = [
  'shareSubject',
  'shareHeading',
  'shareBody',
  'shareButtonLabel',
  'reminderSubject',
  'reminderHeading',
  'reminderBody',
  'reminderButtonLabel',
  'reminderDaysBefore',
] as const

const SHARE_WORDS = ['clientName', 'galleryTitle', 'passwordNote']
const REMINDER_WORDS = ['clientName', 'galleryTitle', 'expiresAt']

// Each piece of wording: what the settings page calls it, and the {{words}} filled in when it is
// sent (see the share route and the expiry cron). A blank button label falls back to a standard one.
const WORDING: Record<string, { name: string; words: string[]; mayBeBlank?: boolean }> = {
  shareSubject: { name: 'Gallery sharing subject', words: SHARE_WORDS },
  shareHeading: { name: 'Gallery sharing heading', words: SHARE_WORDS },
  shareBody: { name: 'Gallery sharing message', words: SHARE_WORDS },
  shareButtonLabel: { name: 'Gallery sharing button', words: [], mayBeBlank: true },
  reminderSubject: { name: 'Expiry reminder subject', words: REMINDER_WORDS },
  reminderHeading: { name: 'Expiry reminder heading', words: REMINDER_WORDS },
  reminderBody: { name: 'Expiry reminder message', words: REMINDER_WORDS },
  reminderButtonLabel: { name: 'Expiry reminder button', words: [], mayBeBlank: true },
}

/** What is wrong with the wording a client would receive, or null. */
function wordingProblem(data: Record<string, unknown>): string | null {
  for (const [key, { name, words, mayBeBlank }] of Object.entries(WORDING)) {
    if (!(key in data)) continue
    const value = data[key]
    if (typeof value !== 'string' || (!mayBeBlank && !value.trim())) return `${name} cannot be blank.`
    const unknown = (value.match(/\{\{[^{}]*\}\}/g) ?? []).find((found) => !words.includes(found.slice(2, -2)))
    if (!unknown) continue
    return words.length
      ? `${name}: ${unknown} is not filled in. You can use ${words.map((w) => `{{${w}}}`).join(', ')}.`
      : `${name}: ${unknown} is not filled in. Button text is used as typed.`
  }
  return null
}

export async function POST(request: Request) {
  const auth = await requireAdminUser()
  if (auth instanceof NextResponse) return auth
  const { payload } = auth

  const body = await readJsonObject<Record<string, unknown>>(request)
  if (!body) return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })

  const data: Record<string, unknown> = {}
  for (const key of FIELDS) {
    if (key in body) data[key] = body[key]
  }
  if (Object.keys(data).length === 0) {
    return NextResponse.json({ error: 'No valid fields provided' }, { status: 400 })
  }
  // A whole number of days. Anything else would reach the database as a failed save with no
  // reason, or (blank turned into 0) quietly change when clients are reminded.
  if ('reminderDaysBefore' in data) {
    const days = data.reminderDaysBefore
    if (typeof days !== 'number' || !Number.isInteger(days) || days < 0 || days > 365) {
      return NextResponse.json({ error: 'Send the reminder a whole number of days before, between 0 and 365.' }, { status: 400 })
    }
  }

  // A blank subject is refused by the email service, and a mistyped {{word}} reaches the client.
  const problem = wordingProblem(data)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })

  try {
    await payload.updateGlobal({ slug: 'email-templates', data })
  } catch (err) {
    console.error('[email-templates/save] failed to save templates:', err)
    return NextResponse.json({ error: 'Failed to save settings' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
