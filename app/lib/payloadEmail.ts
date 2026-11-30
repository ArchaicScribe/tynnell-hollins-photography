import { EMAIL_FROM } from './constants'

type Addr = string | { name?: string; address?: string }
export type PayloadMessage = { to?: unknown; from?: unknown; subject?: string; html?: unknown; text?: unknown }
type Mailer = { emails: { send: (message: { from: string; to: string | string[]; subject: string; html: string }) => Promise<{ error?: unknown }> } }
type Logger = { error: (entry: { msg: string; err: unknown }) => void }

const address = (a: Addr | undefined) => (typeof a === 'string' ? a : (a?.address ?? ''))

// Sends Payload's own mail (password resets) through Resend. It never throws, so asking for
// a reset looks the same whether or not the account exists, but every failure is logged:
// Resend reports a refusal in its answer rather than throwing.
export async function sendPayloadEmail(mailer: Mailer, message: PayloadMessage, logger: Logger): Promise<void> {
  const rawTo = message.to as Addr | Addr[] | undefined
  const to = Array.isArray(rawTo) ? rawTo.map(address).filter(Boolean) : address(rawTo)

  const rawFrom = message.from as Addr | undefined
  // The default sender is on the domain the mail service has verified; any other is refused.
  let from = EMAIL_FROM
  if (typeof rawFrom === 'string' && rawFrom) from = rawFrom
  else if (rawFrom && typeof rawFrom === 'object' && rawFrom.address) from = `${rawFrom.name ?? 'Tynnell Hollins Photography'} <${rawFrom.address}>`

  try {
    const result = await mailer.emails.send({
      from,
      to,
      subject: message.subject ?? '(no subject)',
      html: (message.html as string) ?? (message.text as string) ?? '',
    })
    if (result?.error) logger.error({ msg: 'Resend refused an email', err: result.error })
  } catch (err) {
    logger.error({ msg: 'Resend email send failed', err })
  }
}
