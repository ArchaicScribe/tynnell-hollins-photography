// Stands in for the database behind a gallery's download count: the rows, and the per-gallery
// advisory lock that makes a second request wait for the first to finish.
export function fakeDownloadsTable() {
  let rows: { gallery: number; photo: number }[] = []
  let lock: Promise<void> = Promise.resolve()

  const run = async (text: string, params: unknown[] = []) => {
    await Promise.resolve()
    if (text.startsWith('SELECT photo_id FROM gallery_downloads')) {
      return { rows: rows.filter(r => r.gallery === params[0]).map(r => ({ photo_id: r.photo })) }
    }
    if (text.startsWith('INSERT INTO gallery_downloads')) {
      rows.push({ gallery: Number(params[0]), photo: Number(params[1]) })
    }
    return { rows: [] }
  }

  const connect = async () => {
    let unlock: (() => void) | undefined
    let inTransaction = false
    return {
      query: async (text: string, params?: unknown[]) => {
        if (text === 'BEGIN') inTransaction = true
        if (text.includes('pg_advisory_xact_lock')) {
          // Outside a transaction the database lets the lock go at once.
          if (!inTransaction) return { rows: [] }
          const held = lock
          let done!: () => void
          lock = new Promise<void>(resolve => { done = resolve })
          await held
          unlock = done
          return { rows: [] }
        }
        const result = await run(text, params)
        if (text === 'COMMIT' || text === 'ROLLBACK') unlock?.()
        return result
      },
      release: () => {},
    }
  }

  return {
    pool: { connect, query: run },
    clear: () => {
      rows = []
      lock = Promise.resolve()
    },
  }
}
