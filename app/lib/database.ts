import type { EventEmitter } from 'node:events'

// pg reads sslmode from the address in place of the `ssl` option beside it. Today it treats these
// three as "verify-full"; pg 9 will accept any certificate for them, so say what is meant.
export function verifiedConnectionString(address: string): string {
  return address.replace(/([?&]sslmode=)(prefer|require|verify-ca)(?=&|$)/, '$1verify-full')
}

// The database host closes idle connections as a matter of course, and the pool opens a new one
// when next needed. With nothing listening, Node treats each closing as an uncaught error. Only
// the code and message are written down: the error also carries the whole connection.
// No pool means Payload was started without a database connection.
export function watchIdleConnections(pool: Pick<EventEmitter, 'on'> | undefined): void {
  pool?.on('error', (error: Error & { code?: string }) => {
    console.warn(`[database] idle connection closed (${error.code ?? 'no code'}): ${error.message}`)
  })
}
