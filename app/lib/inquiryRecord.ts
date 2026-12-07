import { getPayload } from 'payload'
import config from '@payload-config'

export interface InquiryCopy {
  name: string
  email: string
  phone?: unknown
  form: string
  /** The other answers, by question. Anything left empty is dropped. */
  answers: Record<string, unknown>
  message?: unknown
}

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value : undefined

// A database error can quote the row it was writing, so only its kind goes in the logs.
const kindOf = (err: unknown): string => {
  const error = err as { name?: string; cause?: { code?: string } }
  return error?.cause?.code ?? error?.name ?? 'unknown error'
}

/**
 * Keeps the studio's copy of an inquiry. It never stops the email: if the copy cannot be saved
 * this says so in the logs and returns null.
 */
export async function saveInquiry({ answers, name, email, phone, form, message }: InquiryCopy): Promise<number | null> {
  try {
    const payload = await getPayload({ config })
    const details = Object.entries(answers)
      .flatMap(([question, answer]) => (text(answer) ? [`${question}: ${answer}`] : []))
      .join('\n')
    const saved = await payload.create({
      collection: 'inquiries',
      data: { name, email, phone: text(phone), form, details: details || undefined, message: text(message), emailed: false },
    })
    return saved.id
  } catch (err) {
    console.error('[inquiries] could not save a copy:', kindOf(err))
    return null
  }
}

/** Records that the studio's email was accepted. Left unmarked, the list flags the inquiry. */
export async function markInquiryEmailed(id: number | null): Promise<void> {
  if (id === null) return
  try {
    const payload = await getPayload({ config })
    await payload.update({ collection: 'inquiries', id, data: { emailed: true } })
  } catch (err) {
    console.error('[inquiries] could not mark a copy as emailed:', kindOf(err))
  }
}
