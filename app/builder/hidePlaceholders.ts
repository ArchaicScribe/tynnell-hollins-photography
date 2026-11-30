import type { Data } from '@measured/puck'

// Launch guard: some pages were published with "[Placeholder]" words (see placeholderWords.ts)
// so they could be reviewed before Tynnell's copy existed. Visitors never see them: marked
// text counts as blank, and each block's own empty rules take it from there. Pure, so it can
// be tested without a page request. Preview and the editor do not go through this.
export const PLACEHOLDER_MARK = '[Placeholder]'

type Loose = Record<string, unknown>

const isMarked = (line: string) => line.trimStart().startsWith(PLACEHOLDER_MARK)
const isObject = (v: unknown): v is Loose => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

// True when any text inside the value still carries the mark.
function hasMark(value: unknown): boolean {
  if (typeof value === 'string') return value.split('\n').some(isMarked)
  if (Array.isArray(value)) return value.some(hasMark)
  return isObject(value) && Object.values(value).some(hasMark)
}

const hasNoWords = (item: Loose) => Object.values(item).every((v) => typeof v !== 'string' || v.trim() === '')

function strip(value: unknown): unknown {
  if (typeof value === 'string') {
    // A list field holds one item per line, so only the marked lines go.
    return hasMark(value) ? value.split('\n').filter((line) => !isMarked(line)).join('\n').trim() : value
  }
  if (Array.isArray(value)) {
    // A list item that was nothing but placeholder is removed, not left as a blank row.
    return value.flatMap((item) => {
      const next = strip(item)
      return hasMark(item) && isObject(next) && hasNoWords(next) ? [] : [next]
    })
  }
  if (isObject(value)) return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, strip(v)]))
  return value
}

export function hidePlaceholders(data: Data, pageTitle?: string | null): Data {
  const stripped = strip(data) as Data
  return {
    ...stripped,
    content: (stripped.content ?? []).map((block, i) => {
      // A page still needs a headline: where the top one was a placeholder, use the page name.
      if (block.type !== 'Hero' || !hasMark((data.content[i].props as Loose).heading)) return block
      const props = block.props as Loose
      return props.heading ? block : { ...block, props: { ...block.props, heading: pageTitle ?? '' } }
    }),
  }
}
