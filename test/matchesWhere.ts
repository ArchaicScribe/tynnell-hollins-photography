// A stand-in for the database's `where` filter, so a test checks which records come back
// rather than how the question was worded.
type Doc = Record<string, unknown>
type Rule = { equals?: unknown; not_equals?: unknown; in?: unknown[]; not_in?: unknown[] }

export function matches(doc: Doc, where: Record<string, unknown> = {}): boolean {
  return Object.entries(where).every(([field, rule]) => {
    if (field === 'and') return (rule as Record<string, unknown>[]).every((part) => matches(doc, part))
    const { equals, not_equals, in: within, not_in } = rule as Rule
    if (equals !== undefined) return doc[field] === equals
    if (not_equals !== undefined) return doc[field] !== not_equals
    if (within) return within.includes(doc[field])
    if (not_in) return !not_in.includes(doc[field])
    throw new Error(`matches() does not know the rule on ${field}`)
  })
}
